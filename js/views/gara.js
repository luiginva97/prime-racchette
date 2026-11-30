// Gironi e tabellone di una categoria in una tappa: vista pubblica e gestione organizzatori.
import { sb, q, impostazioni, elencoCategorie } from '../db.js';
import { esc, $, $$, toast, modale, conferma, caricamento, vuoto, messaggioErrore } from '../ui.js';
import * as T from '../torneo.js';

const LETTERE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const timers = new WeakMap();

export async function renderGara(el, tappa, catId, opz = {}) {
  const admin = !!opz.admin;
  el.innerHTML = caricamento();
  const [gironi, partite, iscrizioni] = await Promise.all([
    q(sb.from('gironi').select('*, gironi_giocatori(giocatore_id, posizione)').eq('tappa_id', tappa.id).eq('categoria_id', catId).order('nome')),
    q(sb.from('partite').select('*').eq('tappa_id', tappa.id).eq('categoria_id', catId).order('turno').order('ordine')),
    admin ? q(sb.from('iscrizioni').select('giocatore_id, presente').eq('tappa_id', tappa.id).eq('categoria_id', catId)) : Promise.resolve([]),
  ]);
  const idsGiocatori = new Set([...gironi.flatMap(g => g.gironi_giocatori.map(x => x.giocatore_id)), ...iscrizioni.map(i => i.giocatore_id)]);
  const nomi = await caricaNomi([...idsGiocatori], admin);
  const N = id => (id ? esc(nomi[id]?.nome || '?') : '<span class="muted">—</span>');

  const pGironi = partite.filter(p => p.fase === 'girone');
  const pTab = partite.filter(p => p.fase === 'tabellone');
  const classifiche = gironi.map(g => T.classificaGirone(g.gironi_giocatori.map(x => x.giocatore_id), pGironi.filter(p => p.girone_id === g.id)));
  const gironiFiniti = pGironi.length > 0 && pGironi.every(p => p.vincitore);
  const turniTot = Math.max(0, ...pTab.map(p => p.turno));
  const finale = pTab.find(p => p.turno === turniTot);
  const presenti = iscrizioni.filter(i => i.presente !== false);

  let barra = '';
  if (admin) {
    barra = `
      <div class="admin-bar">
        <div class="admin-steps">
          <span class="step ${gironi.length ? 'done' : 'todo'}">1. Gironi</span>
          <span class="step ${gironiFiniti ? 'done' : pGironi.length ? 'doing' : 'todo'}">2. Partite dei gironi</span>
          <span class="step ${finale?.vincitore ? 'done' : pTab.length ? 'doing' : 'todo'}">3. Tabellone</span>
          <span class="step" id="step-ris">4. Risultati e punti</span>
        </div>
        <div class="admin-actions">
          <label class="inline-field" for="dim-girone">Giocatori per girone
            <select id="dim-girone" class="select-sm"><option>3</option><option selected>4</option><option>5</option><option>6</option></select>
          </label>
          <button class="btn btn-ghost btn-sm" id="gen-gironi">${gironi.length ? 'Rifai i gironi' : 'Genera gironi'} (${presenti.length} presenti)</button>
          <button class="btn btn-primary btn-sm" id="gen-tab" ${gironiFiniti && gironi.length > 0 ? '' : 'disabled'} title="${gironiFiniti ? '' : 'Completa prima tutte le partite dei gironi'}">${pTab.length ? 'Rifai il tabellone' : 'Genera tabellone'}</button>
          <button class="btn btn-ghost btn-sm" id="stampa-fogli" ${gironi.length ? '' : 'disabled'} title="Un foglio per girone, da lasciare sul tavolo">Stampa fogli gironi</button>
          <button class="btn btn-accent btn-sm" id="calc-ris" ${(pTab.length ? finale?.vincitore : gironiFiniti) ? '' : 'disabled'}>Calcola risultati e punti</button>
        </div>
      </div>`;
  }

  if (!gironi.length) {
    el.innerHTML = barra + vuoto(admin ? 'Gironi non ancora creati' : 'Gironi non ancora pubblicati',
      admin ? `Ci sono ${presenti.length} giocatori iscritti e presenti in questa categoria. Segna gli assenti nella scheda Iscrizioni, poi genera i gironi.` : 'Torna a controllare il giorno della gara.');
    if (admin) collegaAdmin();
    return;
  }

  el.innerHTML = `${barra}
    ${pTab.length ? `<h3 class="sub">Tabellone</h3>${htmlTabellone(pTab, turniTot, N, admin)}` : ''}
    <h3 class="sub">Gironi</h3>
    <div class="gironi-grid">
      ${gironi.map((g, gi) => `
        <article class="card girone">
          <header class="girone-head"><h4>Girone ${esc(g.nome)}</h4>${g.tavolo ? `<span class="tag">Tavolo ${esc(g.tavolo)}</span>` : ''}</header>
          <table class="table compact standings">
            <thead><tr><th class="num">#</th><th>Giocatore</th><th class="num" title="Vittorie">V</th><th class="num" title="Set vinti-persi">Set</th><th class="num" title="Punti fatti-subiti">Pt</th></tr></thead>
            <tbody>${classifiche[gi].map(r => `
              <tr class="${r.posizione <= tappa.qualificati_per_girone && pTab.length ? 'qualified' : ''}">
                <td class="num">${r.giocate ? r.posizione : '–'}</td><td>${N(r.id)}</td>
                <td class="num">${r.vinte}</td><td class="num">${r.setV}-${r.setP}</td><td class="num">${r.puntiV}-${r.puntiP}</td>
              </tr>`).join('')}</tbody>
          </table>
          <ul class="matches">
            ${pGironi.filter(p => p.girone_id === g.id).map(p => rigaPartita(p, N, admin)).join('')}
          </ul>
        </article>`).join('')}
    </div>`;

  if (admin) collegaAdmin();
  $$('[data-partita]', el).forEach(b => b.addEventListener('click', () => {
    const p = partite.find(x => x.id === Number(b.dataset.partita));
    if (p.g1 && p.g2) editorPunteggio(p, tappa, nomi, partite, () => renderGara(el, tappa, catId, opz));
  }));

  // aggiornamento automatico per il pubblico durante la gara
  if (!admin && tappa.stato === 'in_corso' && !timers.has(el)) {
    const t = setInterval(() => {
      if (!document.body.contains(el)) { clearInterval(t); timers.delete(el); return; }
      if (!document.querySelector('.modal-wrap')) renderGara(el, tappa, Number($('#gara-cat')?.value || catId), opz);
    }, 30000);
    timers.set(el, t);
  }

  function collegaAdmin() {
    $('#stampa-fogli', el)?.addEventListener('click', () => stampaFogli(tappa, catId, gironi, pGironi, nomi));
    $('#gen-gironi', el)?.addEventListener('click', async () => {
      if (presenti.length < 2) { toast('Servono almeno 2 giocatori presenti.', 'error'); return; }
      if (gironi.length && !await conferma('Rifare i gironi?', 'Gironi, partite, tabellone e risultati di questa categoria verranno cancellati e ricreati da zero.', 'Rifai i gironi', true)) return;
      try {
        await generaGironi(tappa, catId, presenti.map(i => i.giocatore_id), Number($('#dim-girone', el).value));
        toast('Gironi creati.');
        renderGara(el, tappa, catId, opz);
      } catch (e) { toast(messaggioErrore(e), 'error'); }
    });
    $('#gen-tab', el)?.addEventListener('click', async () => {
      if (pTab.length && !await conferma('Rifare il tabellone?', 'Tutte le partite del tabellone e i risultati di questa categoria verranno cancellati.', 'Rifai il tabellone', true)) return;
      try {
        const qual = classifiche.map(c => c.slice(0, tappa.qualificati_per_girone).map(r => r.id));
        await generaTabellone(tappa, catId, qual);
        toast('Tabellone creato.');
        renderGara(el, tappa, catId, opz);
      } catch (e) { toast(messaggioErrore(e), 'error'); }
    });
    $('#calc-ris', el)?.addEventListener('click', async () => {
      try {
        const piazz = T.calcolaPiazzamenti(pTab, classifiche, tappa.qualificati_per_girone);
        await q(sb.from('risultati').delete().eq('tappa_id', tappa.id).eq('categoria_id', catId));
        const imp = await impostazioni(true);
        const tab = Array.isArray(imp.tabella_punti) && imp.tabella_punti.length ? imp.tabella_punti : T.TABELLA_PUNTI;
        const righe = Object.entries(piazz).map(([gid, p]) => ({ tappa_id: tappa.id, categoria_id: catId, giocatore_id: Number(gid), piazzamento: p, punti: T.puntiPerPiazzamento(p, tab, imp.punti_partecipazione ?? 0) }));
        if (righe.length) await q(sb.from('risultati').insert(righe));
        toast(`Risultati salvati per ${righe.length} giocatori. La classifica del circuito è aggiornata.`);
        $('#step-ris', el)?.classList.add('done');
      } catch (e) { toast(messaggioErrore(e), 'error'); }
    });
  }
}

async function caricaNomi(ids, admin) {
  if (!ids.length) return {};
  if (admin) {
    const r = await q(sb.from('giocatori').select('id, nome, cognome, societa_id').in('id', ids));
    return Object.fromEntries(r.map(g => [g.id, { nome: `${g.nome} ${g.cognome}`, societa_id: g.societa_id }]));
  }
  const r = await q(sb.from('giocatori_pub').select('id, nome_pubblico, societa_id').in('id', ids));
  return Object.fromEntries(r.map(g => [g.id, { nome: g.nome_pubblico, societa_id: g.societa_id }]));
}

function testoSets(p) {
  if (!p.vincitore) return '';
  if (!p.sets?.length) return p.bye ? 'bye' : 'a tavolino';
  return p.sets.map(([a, b]) => `${a}-${b}`).join(', ');
}

function rigaPartita(p, N, admin) {
  const s1 = p.sets?.filter(([a, b]) => a > b).length || 0, s2 = (p.sets?.length || 0) - s1;
  const contenuto = `
    <span class="m-turno">T${p.turno}</span>
    <span class="m-g ${p.vincitore === p.g1 ? 'win' : ''}">${N(p.g1)}</span>
    <span class="m-score">${p.vincitore ? (p.sets?.length ? `${s1}–${s2}` : 'W.O.') : 'vs'}</span>
    <span class="m-g right ${p.vincitore === p.g2 ? 'win' : ''}">${N(p.g2)}</span>
    ${p.vincitore ? `<small class="m-sets">${testoSets(p)}</small>` : ''}`;
  return `<li>${admin ? `<button class="match-row editable" data-partita="${p.id}" aria-label="Inserisci punteggio">${contenuto}</button>` : `<div class="match-row">${contenuto}</div>`}</li>`;
}

function htmlTabellone(pTab, turniTot, N, admin) {
  const turni = [];
  for (let t = 1; t <= turniTot; t++) turni.push(pTab.filter(p => p.turno === t).sort((a, b) => a.ordine - b.ordine));
  return `<div class="bracket-scroll"><div class="bracket" style="--turni:${turniTot}">
    ${turni.map((lista, i) => `
      <div class="b-col">
        <h5>${T.nomeTurno(i + 1, turniTot)}</h5>
        <div class="b-matches">
          ${lista.map(p => {
            const s1 = p.sets?.filter(([a, b]) => a > b).length || 0, s2 = (p.sets?.length || 0) - s1;
            const puo = admin && p.g1 && p.g2 && !p.bye;
            const tag = puo ? 'button' : 'div';
            return `<${tag} class="b-match ${puo ? 'editable' : ''} ${p.bye ? 'bye' : ''}" ${puo ? `data-partita="${p.id}" aria-label="Inserisci punteggio"` : ''}>
              <span class="b-p ${p.vincitore && p.vincitore === p.g1 ? 'win' : ''}"><span>${p.g1 ? N(p.g1) : p.bye && p.turno === 1 ? '<span class="muted">bye</span>' : '<span class="muted">—</span>'}</span><b>${p.sets?.length ? s1 : ''}</b></span>
              <span class="b-p ${p.vincitore && p.vincitore === p.g2 ? 'win' : ''}"><span>${p.g2 ? N(p.g2) : p.bye && p.turno === 1 ? '<span class="muted">bye</span>' : '<span class="muted">—</span>'}</span><b>${p.sets?.length ? s2 : ''}</b></span>
              ${p.vincitore && p.sets?.length ? `<small>${testoSets(p)}</small>` : ''}
            </${tag}>`;
          }).join('')}
        </div>
      </div>`).join('')}
  </div></div>`;
}

async function cancellaCategoria(tappaId, catId, soloTabellone = false) {
  await q(sb.from('risultati').delete().eq('tappa_id', tappaId).eq('categoria_id', catId));
  await q(sb.from('partite').delete().eq('tappa_id', tappaId).eq('categoria_id', catId).eq('fase', 'tabellone'));
  if (!soloTabellone) {
    await q(sb.from('partite').delete().eq('tappa_id', tappaId).eq('categoria_id', catId));
    await q(sb.from('gironi').delete().eq('tappa_id', tappaId).eq('categoria_id', catId));
  }
}

async function generaGironi(tappa, catId, ids, dim) {
  const pub = await q(sb.from('giocatori_pub').select('id, societa_id').in('id', ids));
  const gruppi = T.creaGironi(pub, dim);
  await cancellaCategoria(tappa.id, catId);
  const gironi = await q(sb.from('gironi').insert(gruppi.map((_, i) => ({ tappa_id: tappa.id, categoria_id: catId, nome: LETTERE[i] || String(i + 1) }))).select('id, nome').order('id'));
  const membri = [], partite = [];
  gruppi.forEach((gr, i) => {
    const gid = gironi[i].id;
    gr.forEach((x, k) => membri.push({ girone_id: gid, giocatore_id: x.id, posizione: k + 1 }));
    T.roundRobin(gr.map(x => x.id)).forEach((m, k) => partite.push({
      tappa_id: tappa.id, categoria_id: catId, fase: 'girone', girone_id: gid, turno: m.turno, ordine: k, g1: m.a, g2: m.b,
    }));
  });
  await q(sb.from('gironi_giocatori').insert(membri));
  if (partite.length) await q(sb.from('partite').insert(partite));
  if (tappa.stato !== 'in_corso' && tappa.stato !== 'conclusa') {
    await q(sb.from('tappe').update({ stato: 'in_corso' }).eq('id', tappa.id));
    tappa.stato = 'in_corso';
  }
}

async function generaTabellone(tappa, catId, qualificati) {
  const tab = T.creaTabellone(qualificati);
  if (tab.turni < 1) throw new Error('Servono almeno 2 qualificati per il tabellone');
  await cancellaCategoria(tappa.id, catId, true);
  const m = [];
  for (let t = 1; t <= tab.turni; t++) {
    const n = tab.size / 2 ** t;
    m[t] = Array.from({ length: n }, (_, i) => ({ tappa_id: tappa.id, categoria_id: catId, fase: 'tabellone', turno: t, ordine: i, g1: null, g2: null, vincitore: null, bye: false, sets: [] }));
  }
  tab.primoTurno.forEach((c, i) => {
    Object.assign(m[1][i], { g1: c.g1, g2: c.g2 });
    if (!c.g1 || !c.g2) {
      const w = c.g1 || c.g2;
      Object.assign(m[1][i], { bye: true, vincitore: w });
      if (tab.turni > 1 && w) {
        const s = T.prossimoSlot(1, i);
        m[s.turno][s.ordine][s.lato] = w;
      }
    }
  });
  await q(sb.from('partite').insert(m.slice(1).flat()));
}

function editorPunteggio(p, tappa, nomi, tutte, fatto) {
  const sv = tappa.set_vincenti;
  const maxSet = sv * 2 - 1;
  const n1 = esc(nomi[p.g1]?.nome || ''), n2 = esc(nomi[p.g2]?.nome || '');
  const righe = Array.from({ length: maxSet }, (_, i) => {
    const s = p.sets?.[i] || ['', ''];
    return `<div class="set-row">
      <span class="set-n">Set ${i + 1}</span>
      <input type="number" inputmode="numeric" min="0" max="99" id="s${i}a" value="${s[0]}" aria-label="Set ${i + 1}, punti di ${n1}">
      <span>–</span>
      <input type="number" inputmode="numeric" min="0" max="99" id="s${i}b" value="${s[1]}" aria-label="Set ${i + 1}, punti di ${n2}">
    </div>`;
  }).join('');
  modale('Risultato partita', `
    <form id="f-score" novalidate>
      <div class="score-head"><span>${n1}</span><span class="muted">vs</span><span>${n2}</span></div>
      <p class="hint">Al meglio dei ${maxSet} set: lascia vuoti i set non giocati.</p>
      <div class="sets">${righe}</div>
      <p class="score-live" id="score-live" aria-live="polite"></p>
      <div class="row-end">
        <button type="submit" class="btn btn-primary">Salva risultato</button>
      </div>
      <details class="more">
        <summary>Ritiro, assenza o correzione</summary>
        <div class="row-wrap">
          <button type="button" class="btn btn-ghost btn-sm" data-wo="${p.g1}">Vince ${n1} a tavolino</button>
          <button type="button" class="btn btn-ghost btn-sm" data-wo="${p.g2}">Vince ${n2} a tavolino</button>
          ${p.vincitore ? '<button type="button" class="btn btn-ghost btn-sm danger" data-reset>Cancella risultato</button>' : ''}
        </div>
      </details>
    </form>`, (el, chiudi) => {
    const leggi = () => {
      const sets = [];
      for (let i = 0; i < maxSet; i++) {
        const a = el.querySelector(`#s${i}a`).value, b = el.querySelector(`#s${i}b`).value;
        if (a === '' && b === '') continue;
        sets.push([Number(a), Number(b)]);
      }
      return sets;
    };
    const live = el.querySelector('#score-live');
    const aggiorna = () => {
      const sets = leggi();
      if (!sets.length) { live.textContent = ''; live.className = 'score-live'; return; }
      const e = T.esitoPartita(sets, sv);
      live.textContent = e.valido ? `Vince ${e.vincitore === 1 ? nomi[p.g1]?.nome : nomi[p.g2]?.nome} ${Math.max(e.s1, e.s2)}–${Math.min(e.s1, e.s2)}` : e.errore;
      live.className = `score-live ${e.valido ? 'ok' : 'err'}`;
    };
    el.querySelectorAll('.sets input').forEach(i => i.addEventListener('input', aggiorna));
    aggiorna();

    const salva = async (sets, vincitore) => {
      try {
        await q(sb.from('partite').update({ sets, vincitore, updated_at: new Date().toISOString() }).eq('id', p.id));
        if (p.fase === 'tabellone') await propaga(p, vincitore, tutte);
        chiudi();
        toast(vincitore ? 'Risultato salvato.' : 'Risultato cancellato.');
        fatto();
      } catch (e) { toast(messaggioErrore(e), 'error'); }
    };
    el.querySelector('#f-score').addEventListener('submit', e => {
      e.preventDefault();
      const sets = leggi();
      const r = T.esitoPartita(sets, sv);
      if (!r.valido) { live.textContent = r.errore; live.className = 'score-live err'; return; }
      salva(sets, r.vincitore === 1 ? p.g1 : p.g2);
    });
    el.querySelectorAll('[data-wo]').forEach(b => b.addEventListener('click', () => salva([], Number(b.dataset.wo))));
    el.querySelector('[data-reset]')?.addEventListener('click', () => salva([], null));
  });
}

// Porta il vincitore al turno successivo; se cambia, azzera il risultato già inserito dopo.
async function propaga(p, vincitore, tutte) {
  const s = T.prossimoSlot(p.turno, p.ordine);
  const next = tutte.find(x => x.fase === 'tabellone' && x.turno === s.turno && x.ordine === s.ordine);
  if (!next) return;
  const prima = next[s.lato];
  if (prima === vincitore) return;
  const agg = { [s.lato]: vincitore };
  if (next.vincitore) { agg.vincitore = null; agg.sets = []; }
  await q(sb.from('partite').update(agg).eq('id', next.id));
  if (next.vincitore) {
    toast('Il turno successivo è stato azzerato perché il vincitore è cambiato.', 'warn');
    await propaga(next, null, tutte);
  }
}


/** Fogli da tavolo: per ogni girone l'elenco delle partite con le caselle dei set e la griglia della classifica. */
async function stampaFogli(tappa, catId, gironi, pGironi, nomi) {
  const w = window.open('', '_blank');
  if (!w) { toast('Il browser ha bloccato la finestra: consenti i popup per questo sito.', 'error'); return; }
  const cat = (await elencoCategorie()).find(c => c.id === catId);
  const nset = (tappa.set_vincenti || 2) * 2 - 1;
  const nm = id => esc(nomi[id]?.nome || '');
  const fogli = gironi.map(g => {
    const ids = g.gironi_giocatori.slice().sort((a, b) => (a.posizione || 0) - (b.posizione || 0)).map(x => x.giocatore_id);
    const partite = pGironi.filter(p => p.girone_id === g.id).sort((a, b) => a.turno - b.turno || a.ordine - b.ordine);
    return `<section class="foglio">
      <header><div><small>${esc(tappa.titolo)} · ${esc(cat?.nome || '')}</small><h1>Girone ${esc(g.nome)}</h1></div>${g.tavolo ? `<div class="tav">Tavolo ${esc(g.tavolo)}</div>` : ''}</header>
      <table class="partite"><thead><tr><th>#</th><th>Giocatore</th>${Array.from({ length: nset }, (_, i) => `<th class="set">${i + 1}° set</th>`).join('')}<th>Giocatore</th><th class="vinc">Vince</th></tr></thead>
        <tbody>${partite.map((p, i) => `<tr><td>${i + 1}</td><td>${nm(p.g1)}</td>${Array.from({ length: nset }, (_, k) => `<td class="set">${p.sets?.[k] ? `${p.sets[k][0]}–${p.sets[k][1]}` : '&nbsp;–&nbsp;'}</td>`).join('')}<td>${nm(p.g2)}</td><td class="vinc">${p.vincitore ? nm(p.vincitore) : ''}</td></tr>`).join('')}</tbody></table>
      <h2>Classifica</h2>
      <table class="griglia"><thead><tr><th></th>${ids.map((_, i) => `<th>${i + 1}</th>`).join('')}<th>Vinte</th><th>Set</th><th>Pos.</th></tr></thead>
        <tbody>${ids.map((id, r) => `<tr><th>${r + 1}. ${nm(id)}</th>${ids.map((_, c) => `<td class="${r === c ? 'x' : ''}"></td>`).join('')}<td></td><td></td><td></td></tr>`).join('')}</tbody></table>
      <p class="note">Set a 11 punti, 2 di scarto. Al meglio dei ${nset} set. Riportare i punteggi sul sito appena finita la partita.</p>
    </section>`;
  }).join('');
  w.document.write(`<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Fogli gironi · ${esc(cat?.nome || '')}</title>
    <style>
      @page { size: A4 portrait; margin: 12mm; }
      body { font: 12pt/1.35 Inter, system-ui, sans-serif; color: #111; margin: 0; }
      .foglio { page-break-after: always; padding: 4mm 0; }
      header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #10243f; padding-bottom: 6px; margin-bottom: 12px; }
      header small { color: #555; } h1 { margin: 2px 0 0; font-size: 22pt; } h2 { font-size: 13pt; margin: 18px 0 6px; }
      .tav { font-size: 16pt; font-weight: 800; border: 2px solid #10243f; border-radius: 8px; padding: 4px 12px; }
      table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #999; padding: 7px 6px; text-align: left; }
      th { background: #eef1f5; font-size: 10pt; } td.set, th.set { width: 15mm; text-align: center; } td.vinc, th.vinc { width: 34mm; }
      .griglia td { width: 14mm; height: 11mm; } .griglia td.x { background: #444; } .griglia th:first-child { width: 55mm; }
      .note { font-size: 9.5pt; color: #444; margin-top: 10px; }
    </style></head><body>${fogli}<script>window.onload = () => setTimeout(() => window.print(), 300);<\/script></body></html>`);
  w.document.close();
}
