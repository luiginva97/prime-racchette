// Pannello organizzatori.
import { sb, q, sessione, isAdmin, elencoSocieta, elencoCategorie, impostazioni, STATI_FITET } from '../db.js';
import { badgeFitet } from './area.js';
import { esc, $, $$, toast, modale, conferma, caricamento, vuoto, dataBreve, statoChip, scaricaCSV, messaggioErrore, STATI_TAPPA } from '../ui.js';
import { renderGara } from './gara.js';

const SEZIONI = [
  ['tappe', 'Tappe'],
  ['iscrizioni', 'Iscrizioni'],
  ['gara', 'Giorno di gara'],
  ['account', 'Account'],
  ['societa', 'Società e categorie'],
];
const stato = { sezione: 'tappe', tappaId: null };

export async function admin(app) {
  if (!sessione.user) { location.hash = '#accedi'; return; }
  if (!isAdmin()) { app.innerHTML = `<div class="wrap section">${vuoto('Area riservata agli organizzatori', 'Il tuo account non ha i permessi di organizzazione.', '<a class="btn btn-primary" href="#area">Vai ai tuoi giocatori</a>')}</div>`; return; }
  app.innerHTML = `
    <div class="wrap section">
      <h1>Organizzazione</h1>
      <div class="tabs admin-tabs" role="tablist">${SEZIONI.map(([k, t]) => `<button role="tab" class="tab" data-sez="${k}" aria-selected="${stato.sezione === k}">${t}</button>`).join('')}</div>
      <div id="sez"></div>
    </div>`;
  $$('[data-sez]').forEach(b => b.addEventListener('click', () => { stato.sezione = b.dataset.sez; $$('[data-sez]').forEach(x => x.setAttribute('aria-selected', String(x === b))); mostra(); }));
  mostra();
}

async function mostra() {
  const el = $('#sez');
  if (!el) return;
  el.innerHTML = caricamento();
  try {
    await ({ tappe: sezTappe, iscrizioni: sezIscrizioni, gara: sezGara, account: sezAccount, societa: sezSocieta })[stato.sezione](el);
  } catch (e) { el.innerHTML = `<div class="alert alert-error">${esc(messaggioErrore(e))}</div>`; }
}

async function tutteLeTappe() {
  return q(sb.from('tappe').select('*, tappe_categorie(categoria_id), organizzatore:societa_organizzatrice_id(nome)').order('data'));
}

function selettoreTappa(tappe) {
  if (!stato.tappaId || !tappe.some(t => t.id === stato.tappaId)) {
    const prossima = tappe.find(t => ['aperta', 'chiusa', 'in_corso'].includes(t.stato)) || tappe[tappe.length - 1];
    stato.tappaId = prossima?.id || null;
  }
  return `<label class="inline-field" for="sel-tappa">Tappa
    <select id="sel-tappa">${tappe.map(t => `<option value="${t.id}" ${t.id === stato.tappaId ? 'selected' : ''}>${esc(dataBreve(t.data))} · ${esc(t.titolo)}</option>`).join('')}</select></label>`;
}

// ================= TAPPE =================
async function sezTappe(el) {
  const [tappe, categorie] = await Promise.all([tutteLeTappe(), elencoCategorie()]);
  const conteggi = await q(sb.from('iscrizioni').select('tappa_id'));
  const n = id => conteggi.filter(c => c.tappa_id === id).length;
  el.innerHTML = `
    <div class="toolbar"><p class="muted">Le tappe in bozza sono visibili solo agli organizzatori.</p><button class="btn btn-primary" id="nuova-tappa">+ Nuova tappa</button></div>
    ${tappe.length ? `<div class="table-scroll"><table class="table">
      <thead><tr><th>Data</th><th>Tappa</th><th>Stato</th><th>Categorie</th><th class="num">Iscritti</th><th class="actions"><span class="sr-only">Azioni</span></th></tr></thead>
      <tbody>${tappe.map(t => `<tr>
        <td class="nowrap">${esc(dataBreve(t.data))}</td>
        <td><strong>${esc(t.titolo)}</strong><small class="block muted">${esc(t.luogo || '')}</small></td>
        <td>${statoChip(t)}</td>
        <td>${(t.tappe_categorie || []).map(tc => esc(categorie.find(c => c.id === tc.categoria_id)?.nome || '')).join(', ') || '<span class="muted">nessuna</span>'}</td>
        <td class="num">${n(t.id)}</td>
        <td class="actions">${t.stato === 'aperta' ? `<button class="btn btn-ghost btn-sm" data-stato="${t.id}:chiusa">Chiudi iscrizioni</button>` : t.stato === 'chiusa' ? `<button class="btn btn-ghost btn-sm" data-stato="${t.id}:aperta">Riapri iscrizioni</button>` : t.stato === 'bozza' ? `<button class="btn btn-ghost btn-sm" data-stato="${t.id}:aperta">Pubblica e apri</button>` : ''}<a class="btn btn-ghost btn-sm" href="#tappa-${t.id}">Apri</a><button class="btn btn-ghost btn-sm" data-mod="${t.id}">Modifica</button><button class="icon-btn danger" data-del="${t.id}" aria-label="Elimina ${esc(t.titolo)}" title="Elimina">✕</button></td>
      </tr>`).join('')}</tbody></table></div>` : vuoto('Nessuna tappa', 'Crea la prima tappa della stagione.')}`;
  $('#nuova-tappa').addEventListener('click', () => formTappa(null, categorie));
  $$('[data-stato]', el).forEach(b => b.addEventListener('click', async () => {
    const [id, nuovo] = b.dataset.stato.split(':');
    const t = tappe.find(x => x.id === Number(id));
    const agg = { stato: nuovo };
    // riaprendo dopo la scadenza, la scadenza va spostata
    if (nuovo === 'aperta' && t.scadenza_iscrizioni && t.scadenza_iscrizioni < new Date().toISOString().slice(0, 10)) agg.scadenza_iscrizioni = null;
    try {
      await q(sb.from('tappe').update(agg).eq('id', t.id));
      toast(nuovo === 'chiusa' ? 'Iscrizioni chiuse.' : agg.scadenza_iscrizioni === null ? 'Iscrizioni riaperte. La scadenza era passata: è stata tolta, impostane una nuova da Modifica.' : 'Iscrizioni aperte.');
      mostra();
    } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $$('[data-mod]', el).forEach(b => b.addEventListener('click', () => formTappa(tappe.find(t => t.id === Number(b.dataset.mod)), categorie)));
  $$('[data-del]', el).forEach(b => b.addEventListener('click', async () => {
    const t = tappe.find(x => x.id === Number(b.dataset.del));
    if (!await conferma('Eliminare la tappa?', `"${esc(t.titolo)}" verrà eliminata con ${n(t.id)} iscrizioni, gironi, partite e risultati. Non si può annullare.`, 'Elimina tappa', true)) return;
    try { await q(sb.from('tappe').delete().eq('id', t.id)); toast('Tappa eliminata.'); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
}

async function formTappa(t, categorie) {
  const societa = await elencoSocieta();
  const catSel = new Set((t?.tappe_categorie || []).map(tc => tc.categoria_id));
  if (!t) categorie.forEach(c => catSel.add(c.id));
  modale(t ? 'Modifica tappa' : 'Nuova tappa', `
    <form id="f-t" novalidate>
      <div class="field"><label for="t-titolo">Titolo</label><input id="t-titolo" value="${esc(t?.titolo || '')}" placeholder="es. 1ª tappa – Limito" required></div>
      <div class="grid-3">
        <div class="field"><label for="t-data">Data</label><input id="t-data" type="date" value="${t?.data || ''}" required></div>
        <div class="field"><label for="t-ora">Ora inizio</label><input id="t-ora" type="time" value="${esc(t?.ora_inizio || '14:30')}"></div>
        <div class="field"><label for="t-scad">Iscrizioni entro</label><input id="t-scad" type="date" value="${t?.scadenza_iscrizioni || ''}"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="t-luogo">Luogo</label><input id="t-luogo" value="${esc(t?.luogo || '')}" placeholder="es. Palestra comunale"></div>
        <div class="field"><label for="t-ind">Indirizzo</label><input id="t-ind" value="${esc(t?.indirizzo || '')}" placeholder="Via, numero, città"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="t-org">Società organizzatrice</label>
          <select id="t-org"><option value="">—</option>${societa.map(s => `<option value="${s.id}" ${t?.societa_organizzatrice_id === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
        <div class="field"><label for="t-stato">Stato</label>
          <select id="t-stato">${Object.entries(STATI_TAPPA).map(([k, v]) => `<option value="${k}" ${(t?.stato || 'aperta') === k ? 'selected' : ''}>${v.testo}</option>`).join('')}</select></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="t-set">Partite</label>
          <select id="t-set"><option value="2" ${t?.set_vincenti !== 3 ? 'selected' : ''}>Al meglio dei 3 set</option><option value="3" ${t?.set_vincenti === 3 ? 'selected' : ''}>Al meglio dei 5 set</option></select></div>
        <div class="field"><label for="t-qual">Qualificati per girone</label>
          <select id="t-qual">${[1, 2, 3].map(x => `<option ${(t?.qualificati_per_girone || 2) === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      </div>
      <fieldset class="field"><legend>Categorie in gara</legend>
        <div class="row-wrap">${categorie.map(c => `<label class="check"><input type="checkbox" name="cat" value="${c.id}" ${catSel.has(c.id) ? 'checked' : ''}> ${esc(c.nome)}</label>`).join('')}</div>
      </fieldset>
      <div class="field"><label for="t-note">Note per le famiglie</label><textarea id="t-note" rows="3" placeholder="es. Quota di iscrizione, cosa portare, parcheggio">${esc(t?.note || '')}</textarea></div>
      <div class="field"><label for="t-loc">Locandina <span class="opt">immagine o PDF</span></label>
        <input id="t-loc" type="file" accept="image/*,application/pdf">
        ${t?.locandina_url ? `<small class="hint">Attuale: <a href="${esc(t.locandina_url)}" target="_blank" rel="noopener">apri</a> · <label class="check inline"><input type="checkbox" id="t-loc-del"> rimuovi</label></small>` : ''}
      </div>
      <p class="form-error" id="t-err" role="alert" hidden></p>
      <div class="row-end"><button type="button" class="btn btn-ghost" data-chiudi>Annulla</button><button type="submit" class="btn btn-primary">${t ? 'Salva tappa' : 'Crea tappa'}</button></div>
    </form>`, (el, chiudi) => {
    el.querySelector('#f-t').addEventListener('submit', async e => {
      e.preventDefault();
      const v = id => el.querySelector(id).value.trim();
      const err = el.querySelector('#t-err');
      if (!v('#t-titolo') || !v('#t-data')) { err.textContent = 'Titolo e data sono obbligatori.'; err.hidden = false; return; }
      const btn = el.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'Salvataggio…';
      try {
        const dati = {
          titolo: v('#t-titolo'), data: v('#t-data'), ora_inizio: v('#t-ora') || null, scadenza_iscrizioni: v('#t-scad') || null,
          luogo: v('#t-luogo') || null, indirizzo: v('#t-ind') || null, societa_organizzatrice_id: Number(v('#t-org')) || null,
          stato: v('#t-stato'), set_vincenti: Number(v('#t-set')), qualificati_per_girone: Number(v('#t-qual')), note: v('#t-note') || null,
        };
        if (el.querySelector('#t-loc-del')?.checked) dati.locandina_url = null;
        const salvata = t
          ? await q(sb.from('tappe').update(dati).eq('id', t.id).select().single())
          : await q(sb.from('tappe').insert(dati).select().single());
        const file = el.querySelector('#t-loc').files[0];
        if (file) {
          if (file.size > 8 * 1024 * 1024) throw new Error('La locandina supera 8 MB: riducila e riprova.');
          const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
          const path = `tappa-${salvata.id}-${Date.now()}.${ext}`;
          const { error } = await sb.storage.from('locandine').upload(path, file, { upsert: true, contentType: file.type });
          if (error) throw error;
          const url = sb.storage.from('locandine').getPublicUrl(path).data.publicUrl;
          await q(sb.from('tappe').update({ locandina_url: url }).eq('id', salvata.id));
        }
        const scelte = [...el.querySelectorAll('input[name=cat]:checked')].map(i => Number(i.value));
        await q(sb.from('tappe_categorie').delete().eq('tappa_id', salvata.id));
        if (scelte.length) await q(sb.from('tappe_categorie').insert(scelte.map(c => ({ tappa_id: salvata.id, categoria_id: c }))));
        chiudi();
        toast(t ? 'Tappa aggiornata.' : 'Tappa creata.');
        mostra();
      } catch (ex) {
        btn.disabled = false; btn.textContent = t ? 'Salva tappa' : 'Crea tappa';
        err.textContent = messaggioErrore(ex); err.hidden = false;
      }
    });
  });
}

// ================= ISCRIZIONI =================
async function sezIscrizioni(el) {
  const [tappe, categorie, societa] = await Promise.all([tutteLeTappe(), elencoCategorie(), elencoSocieta()]);
  if (!tappe.length) { el.innerHTML = vuoto('Nessuna tappa', 'Crea prima una tappa.'); return; }
  el.innerHTML = `<div class="toolbar">${selettoreTappa(tappe)}<div class="row-wrap"><button class="btn btn-ghost btn-sm" id="agg-isc">+ Iscrivi un giocatore</button><button class="btn btn-ghost btn-sm" id="csv">Scarica elenco (CSV)</button></div></div><div id="isc-body">${caricamento()}</div>`;
  $('#sel-tappa').addEventListener('change', e => { stato.tappaId = Number(e.target.value); mostra(); });
  const tappa = tappe.find(t => t.id === stato.tappaId);
  const isc = await q(sb.from('iscrizioni').select('*, giocatore:giocatore_id(id, nome, cognome, anno_nascita, sesso, societa_id, stato_fitet, tessera_fitet, classifica_verificata)').eq('tappa_id', tappa.id));
  const daVerificare = isc.filter(i => !i.giocatore?.classifica_verificata).length;
  const profili = await q(sb.from('profili').select('id, nome, cognome, ruolo'));
  const nomeSoc = id => societa.find(s => s.id === id)?.nome || '';
  const chi = id => { const p = profili.find(x => x.id === id); return p ? `${p.nome} ${p.cognome}`.trim() + (p.ruolo === 'responsabile' ? ' (resp.)' : '') : ''; };
  const cats = categorie.filter(c => (tappa.tappe_categorie || []).some(tc => tc.categoria_id === c.id) || isc.some(i => i.categoria_id === c.id));
  const body = $('#isc-body');
  body.innerHTML = (daVerificare ? `<div class="alert alert-warn">${daVerificare === 1 ? '1 iscritto ha' : `${daVerificare} iscritti hanno`} la classifica FITeT ancora da verificare. Controlla sul sito federale (numero di tessera) e segna "Verifica".</div>` : '') + (isc.length ? cats.map(c => {
    const righe = isc.filter(i => i.categoria_id === c.id).sort((a, b) => (a.giocatore?.cognome || '').localeCompare(b.giocatore?.cognome || ''));
    const presenti = righe.filter(r => r.presente !== false).length;
    return `<section class="block">
      <h3>${esc(c.nome)} <span class="count">${righe.length} iscritti · ${presenti} presenti</span></h3>
      ${righe.length ? `<div class="table-scroll"><table class="table compact">
        <thead><tr><th>Giocatore</th><th class="num">Anno</th><th>Società</th><th>Classifica FITeT</th><th>Iscritto da</th><th>Presenza</th><th class="actions"><span class="sr-only">Azioni</span></th></tr></thead>
        <tbody>${righe.map(r => `<tr>
          <td><strong>${esc(r.giocatore?.cognome)} ${esc(r.giocatore?.nome)}</strong></td>
          <td class="num">${r.giocatore?.anno_nascita || '–'}</td>
          <td>${esc(nomeSoc(r.giocatore?.societa_id))}</td>
          <td class="fitet-cell">${badgeFitet(r.giocatore || {})}${r.giocatore?.tessera_fitet ? `<small class="block muted selectable">Tess. ${esc(r.giocatore.tessera_fitet)}</small>` : ''}
            <button class="link-btn" data-verifica="${r.giocatore?.id}">${r.giocatore?.classifica_verificata ? 'Annulla verifica' : 'Verifica'}</button></td>
          <td class="muted">${esc(chi(r.creato_da))}</td>
          <td><div class="seg" role="group" aria-label="Presenza">
            <button class="${r.presente === true ? 'on ok' : ''}" data-pres="${r.id}:true">Presente</button>
            <button class="${r.presente === false ? 'on no' : ''}" data-pres="${r.id}:false">Assente</button>
          </div></td>
          <td class="actions"><button class="icon-btn danger" data-rim="${r.id}" aria-label="Rimuovi iscrizione" title="Rimuovi iscrizione">✕</button></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nessun iscritto in questa categoria.</p>'}
    </section>`;
  }).join('') : vuoto('Nessun iscritto a questa tappa', 'Le iscrizioni fatte dalle società compariranno qui.'));

  $$('[data-pres]', body).forEach(b => b.addEventListener('click', async () => {
    const [id, val] = b.dataset.pres.split(':');
    const r = isc.find(i => i.id === Number(id));
    const nuovo = r.presente === (val === 'true') ? null : val === 'true';
    try {
      await q(sb.from('iscrizioni').update({ presente: nuovo }).eq('id', r.id));
      r.presente = nuovo;
      const grp = b.parentElement;
      grp.querySelectorAll('button').forEach(x => x.className = '');
      if (nuovo !== null) b.className = `on ${nuovo ? 'ok' : 'no'}`;
    } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $$('[data-verifica]', body).forEach(b => b.addEventListener('click', () => verificaClassifica(isc.find(i => i.giocatore?.id === Number(b.dataset.verifica)).giocatore)));
  $$('[data-rim]', body).forEach(b => b.addEventListener('click', async () => {
    const r = isc.find(i => i.id === Number(b.dataset.rim));
    if (!await conferma('Rimuovere l\'iscrizione?', `${esc(r.giocatore?.nome)} ${esc(r.giocatore?.cognome)} non sarà più iscritto a questa tappa.`, 'Rimuovi', true)) return;
    try { await q(sb.from('iscrizioni').delete().eq('id', r.id)); toast('Iscrizione rimossa.'); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $('#csv').addEventListener('click', () => {
    const righe = [['Categoria', 'Cognome', 'Nome', 'Anno', 'Sesso', 'Società', 'Situazione FITeT', 'Tessera', 'Classifica verificata', 'Iscritto da', 'Presenza']];
    for (const r of isc) righe.push([categorie.find(c => c.id === r.categoria_id)?.nome, r.giocatore?.cognome, r.giocatore?.nome, r.giocatore?.anno_nascita, r.giocatore?.sesso, nomeSoc(r.giocatore?.societa_id), STATI_FITET[r.giocatore?.stato_fitet] || '', r.giocatore?.tessera_fitet || '', r.giocatore?.classifica_verificata ? 'sì' : 'no', chi(r.creato_da), r.presente === true ? 'presente' : r.presente === false ? 'assente' : '']);
    scaricaCSV(`iscritti-${tappa.data}.csv`, righe);
  });
  $('#agg-isc').addEventListener('click', () => iscriviDaAdmin(tappa, cats, isc));
}

function verificaClassifica(g) {
  if (!g) return;
  modale('Classifica FITeT', `
    <form id="f-v">
      <p><strong>${esc(g.nome)} ${esc(g.cognome)}</strong>${g.tessera_fitet ? ` · tessera <span class="selectable">${esc(g.tessera_fitet)}</span>` : ''}</p>
      <p class="hint">Controlla la classifica sul sito della FITeT, poi conferma la situazione corretta.</p>
      <div class="field"><label for="v-stato">Situazione</label>
        <select id="v-stato">${Object.entries(STATI_FITET).map(([k, v]) => `<option value="${k}" ${g.stato_fitet === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <label class="check"><input type="checkbox" id="v-ok" ${g.classifica_verificata ? 'checked' : ''}> Classifica verificata</label>
      <div class="row-end"><button type="button" class="btn btn-ghost" data-chiudi>Annulla</button><button class="btn btn-primary">Salva</button></div>
    </form>`, (el, chiudi) => {
    el.querySelector('#f-v').addEventListener('submit', async e => {
      e.preventDefault();
      const stato = el.querySelector('#v-stato').value;
      try {
        await q(sb.from('giocatori').update({ stato_fitet: stato, classifica_verificata: el.querySelector('#v-ok').checked }).eq('id', g.id));
        chiudi();
        toast(stato === 'classificato' ? 'Salvato: il giocatore risulta classificato, valuta se rimuovere l\'iscrizione.' : 'Classifica aggiornata.', stato === 'classificato' ? 'warn' : 'ok');
        mostra();
      } catch (ex) { toast(messaggioErrore(ex), 'error'); }
    });
  });
}

async function iscriviDaAdmin(tappa, cats, isc) {
  const [giocatori, societa] = await Promise.all([q(sb.from('giocatori').select('id, nome, cognome, societa_id').order('cognome')), elencoSocieta()]);
  const nomeSoc = id => societa.find(s => s.id === id)?.nome || '';
  modale('Iscrivi un giocatore', `
    <form id="f-ia">
      <p class="hint">Per un giocatore nuovo, aggiungilo prima da "I miei giocatori".</p>
      <div class="field"><label for="ia-g">Giocatore</label>
        <select id="ia-g">${giocatori.map(g => `<option value="${g.id}">${esc(g.cognome)} ${esc(g.nome)} · ${esc(nomeSoc(g.societa_id))}</option>`).join('')}</select></div>
      <div class="field"><label for="ia-c">Categoria</label>
        <select id="ia-c">${cats.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></div>
      <div class="row-end"><button type="button" class="btn btn-ghost" data-chiudi>Annulla</button><button class="btn btn-primary">Iscrivi</button></div>
    </form>`, (el, chiudi) => {
    el.querySelector('#f-ia').addEventListener('submit', async e => {
      e.preventDefault();
      const gid = Number(el.querySelector('#ia-g').value), cid = Number(el.querySelector('#ia-c').value);
      if (isc.some(i => i.giocatore_id === gid && i.categoria_id === cid)) { toast('Questo giocatore è già iscritto in questa categoria.', 'error'); return; }
      try { await q(sb.from('iscrizioni').insert({ tappa_id: tappa.id, giocatore_id: gid, categoria_id: cid, presente: true })); chiudi(); toast('Iscritto.'); mostra(); }
      catch (ex) { toast(messaggioErrore(ex), 'error'); }
    });
  });
}

// ================= GIORNO DI GARA =================
async function sezGara(el) {
  const [tappe, categorie] = await Promise.all([tutteLeTappe(), elencoCategorie()]);
  if (!tappe.length) { el.innerHTML = vuoto('Nessuna tappa', 'Crea prima una tappa.'); return; }
  const html = selettoreTappa(tappe);
  const tappa = tappe.find(t => t.id === stato.tappaId);
  const cats = categorie.filter(c => (tappa.tappe_categorie || []).some(tc => tc.categoria_id === c.id));
  el.innerHTML = `
    <div class="toolbar">
      ${html}
      <label class="inline-field" for="sel-cat">Categoria
        <select id="sel-cat">${cats.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></label>
      <div class="row-wrap">
        ${tappa.stato !== 'conclusa' ? '<button class="btn btn-ghost btn-sm" id="chiudi-tappa">Segna tappa come conclusa</button>' : '<span class="chip chip-muted">Tappa conclusa</span>'}
      </div>
    </div>
    <p class="hint">Flusso: segna le presenze in Iscrizioni → genera i gironi → tocca una partita per inserire il punteggio → genera il tabellone → calcola risultati e punti. Il pubblico vede tutto in diretta dalla pagina della tappa.</p>
    <div id="gara-admin"></div>`;
  $('#sel-tappa').addEventListener('change', e => { stato.tappaId = Number(e.target.value); mostra(); });
  const disegna = () => renderGara($('#gara-admin'), tappa, Number($('#sel-cat').value), { admin: true });
  $('#sel-cat').addEventListener('change', disegna);
  $('#chiudi-tappa')?.addEventListener('click', async () => {
    if (!await conferma('Concludere la tappa?', 'La tappa verrà mostrata come conclusa, con i risultati pubblici. Ricorda di calcolare risultati e punti per ogni categoria.', 'Concludi tappa')) return;
    try { await q(sb.from('tappe').update({ stato: 'conclusa' }).eq('id', tappa.id)); toast('Tappa conclusa.'); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  });
  if (cats.length) disegna(); else $('#gara-admin').innerHTML = vuoto('Nessuna categoria', 'Aggiungi le categorie alla tappa dalla sezione Tappe.');
}

// ================= ACCOUNT =================
async function sezAccount(el) {
  const [profili, societa, admins, imp] = await Promise.all([
    q(sb.from('profili').select('*').order('created_at', { ascending: false })), elencoSocieta(), q(sb.from('admin_emails').select('*')), impostazioni(true),
  ]);
  const nomeSoc = id => societa.find(s => s.id === id)?.nome || '—';
  const attesa = profili.filter(p => p.ruolo === 'responsabile' && !p.approvato);
  el.innerHTML = `
    <section class="block card">
      <h3>Chi può iscrivere i giocatori alle tappe</h3>
      <div class="choice-row">
        <label class="choice"><input type="radio" name="chi-iscrive" value="true" ${imp.solo_societa ? 'checked' : ''}><span><strong>Solo i responsabili di società</strong><small>I genitori possono inserire i dati, ma l'iscrizione la fa la società</small></span></label>
        <label class="choice"><input type="radio" name="chi-iscrive" value="false" ${imp.solo_societa ? '' : 'checked'}><span><strong>Società e genitori</strong><small>Anche i genitori iscrivono direttamente</small></span></label>
      </div>
    </section>
    <section class="block">
      <h3>Responsabili da approvare <span class="count">${attesa.length}</span></h3>
      ${attesa.length ? `<div class="table-scroll"><table class="table compact"><tbody>${attesa.map(p => `<tr>
        <td><strong>${esc(p.nome)} ${esc(p.cognome)}</strong><small class="block muted selectable">${esc(p.email || '')}${p.telefono ? ' · ' + esc(p.telefono) : ''}</small></td>
        <td>${esc(nomeSoc(p.societa_id))}</td>
        <td class="actions"><button class="btn btn-primary btn-sm" data-ok="${p.id}">Approva</button><button class="btn btn-ghost btn-sm" data-no="${p.id}">Rendi genitore</button></td>
      </tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nessuna richiesta in attesa.</p>'}
    </section>
    <section class="block">
      <h3>Tutti gli account <span class="count">${profili.length}</span></h3>
      <div class="table-scroll"><table class="table compact">
        <thead><tr><th>Nome</th><th>Email</th><th>Ruolo</th><th>Società</th></tr></thead>
        <tbody>${profili.map(p => `<tr><td>${esc(p.nome)} ${esc(p.cognome)}</td><td class="selectable">${esc(p.email || '')}</td>
          <td>${p.ruolo === 'admin' ? 'Organizzazione' : p.ruolo === 'responsabile' ? (p.approvato ? 'Responsabile' : 'Responsabile (in attesa)') : 'Genitore'}</td><td>${esc(nomeSoc(p.societa_id))}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>
    <section class="block">
      <h3>Organizzatori</h3>
      <p class="hint">Chi si registra o è già registrato con una di queste email ha accesso a questo pannello.</p>
      <ul class="plain-list">${admins.map(a => `<li><span class="selectable">${esc(a.email)}</span>${a.email !== sessione.user.email ? `<button class="link-btn danger" data-rimadm="${esc(a.email)}">Rimuovi</button>` : '<small class="muted">tu</small>'}</li>`).join('')}</ul>
      <form id="f-adm" class="row-wrap"><label class="sr-only" for="adm-email">Email nuovo organizzatore</label><input id="adm-email" type="email" placeholder="email@esempio.it"><button class="btn btn-ghost btn-sm">Aggiungi organizzatore</button></form>
    </section>`;
  $$('input[name=chi-iscrive]', el).forEach(r => r.addEventListener('change', async () => {
    try {
      await q(sb.from('impostazioni').update({ solo_societa: r.value === 'true' }).eq('id', 1));
      await impostazioni(true);
      toast(r.value === 'true' ? 'Ora iscrivono solo i responsabili di società.' : 'Ora possono iscrivere anche i genitori.');
    } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $$('[data-ok]', el).forEach(b => b.addEventListener('click', async () => {
    try { await q(sb.from('profili').update({ approvato: true }).eq('id', b.dataset.ok)); toast('Responsabile approvato.'); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $$('[data-no]', el).forEach(b => b.addEventListener('click', async () => {
    try { await q(sb.from('profili').update({ ruolo: 'genitore', approvato: false }).eq('id', b.dataset.no)); toast('Account impostato come genitore.'); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $$('[data-rimadm]', el).forEach(b => b.addEventListener('click', async () => {
    if (!await conferma('Rimuovere l\'organizzatore?', `${esc(b.dataset.rimadm)} non potrà più registrarsi come organizzatore. Se ha già un account, cambia il ruolo dal pannello Supabase.`, 'Rimuovi', true)) return;
    try { await q(sb.from('admin_emails').delete().eq('email', b.dataset.rimadm)); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $('#f-adm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#adm-email').value.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) { toast('Scrivi un\'email valida.', 'error'); return; }
    try { await q(sb.from('admin_emails').insert({ email })); toast('Organizzatore aggiunto.'); mostra(); } catch (ex) { toast(messaggioErrore(ex), 'error'); }
  });
}

// ================= SOCIETÀ E CATEGORIE =================
async function sezSocieta(el) {
  const [societa, categorie] = await Promise.all([elencoSocieta(true), elencoCategorie(true)]);
  el.innerHTML = `
    <div class="two-col">
      <section class="block">
        <h3>Società <span class="count">${societa.length}</span></h3>
        <ul class="plain-list editable-list">${societa.map(s => `<li><span>${esc(s.nome)}${s.citta ? ` <small class="muted">${esc(s.citta)}</small>` : ''}</span><span><button class="link-btn" data-modsoc="${s.id}">Modifica</button> <button class="link-btn danger" data-delsoc="${s.id}">Elimina</button></span></li>`).join('')}</ul>
        <form id="f-soc" class="row-wrap"><label class="sr-only" for="soc-nome">Nome società</label><input id="soc-nome" placeholder="Nome società"><label class="sr-only" for="soc-citta">Città</label><input id="soc-citta" placeholder="Città"><button class="btn btn-ghost btn-sm">Aggiungi società</button></form>
      </section>
      <section class="block">
        <h3>Categorie</h3>
        <ul class="plain-list editable-list">${categorie.map(c => `<li><span><strong>${esc(c.nome)}</strong> <small class="muted">${esc(c.descrizione || '')}</small></span><span><button class="link-btn" data-modcat="${c.id}">Modifica</button> <button class="link-btn danger" data-delcat="${c.id}">Elimina</button></span></li>`).join('')}</ul>
        <button class="btn btn-ghost btn-sm" id="nuova-cat">+ Nuova categoria</button>
      </section>
    </div>`;
  $('#f-soc').addEventListener('submit', async e => {
    e.preventDefault();
    const nome = $('#soc-nome').value.trim();
    if (!nome) return;
    try { await q(sb.from('societa').insert({ nome, citta: $('#soc-citta').value.trim() || null })); toast('Società aggiunta.'); mostra(); } catch (ex) { toast(messaggioErrore(ex), 'error'); }
  });
  $$('[data-modsoc]', el).forEach(b => b.addEventListener('click', () => {
    const s = societa.find(x => x.id === Number(b.dataset.modsoc));
    modale('Modifica società', `<form id="f-ms">
      <div class="field"><label for="ms-nome">Nome</label><input id="ms-nome" value="${esc(s.nome)}"></div>
      <div class="field"><label for="ms-citta">Città</label><input id="ms-citta" value="${esc(s.citta || '')}"></div>
      <div class="row-end"><button type="button" class="btn btn-ghost" data-chiudi>Annulla</button><button class="btn btn-primary">Salva</button></div></form>`, (m, chiudi) => {
      m.querySelector('#f-ms').addEventListener('submit', async e => {
        e.preventDefault();
        try { await q(sb.from('societa').update({ nome: m.querySelector('#ms-nome').value.trim(), citta: m.querySelector('#ms-citta').value.trim() || null }).eq('id', s.id)); chiudi(); mostra(); } catch (ex) { toast(messaggioErrore(ex), 'error'); }
      });
    });
  }));
  $$('[data-delsoc]', el).forEach(b => b.addEventListener('click', async () => {
    const s = societa.find(x => x.id === Number(b.dataset.delsoc));
    if (!await conferma('Eliminare la società?', `"${esc(s.nome)}" si può eliminare solo se non ha giocatori o account collegati.`, 'Elimina', true)) return;
    try { await q(sb.from('societa').delete().eq('id', s.id)); toast('Società eliminata.'); mostra(); } catch (ex) { toast(/foreign key/i.test(ex.message) ? 'Ci sono giocatori, account o tappe collegati a questa società.' : messaggioErrore(ex), 'error'); }
  }));
  const formCat = c => modale(c ? 'Modifica categoria' : 'Nuova categoria', `<form id="f-c">
      <div class="field"><label for="c-nome">Nome</label><input id="c-nome" value="${esc(c?.nome || '')}" placeholder="es. Under 11"></div>
      <div class="field"><label for="c-desc">Descrizione</label><input id="c-desc" value="${esc(c?.descrizione || '')}" placeholder="es. Nati dal 2016 in poi"></div>
      <div class="grid-3">
        <div class="field"><label for="c-da">Nati dal</label><input id="c-da" type="number" value="${c?.anno_da ?? ''}"></div>
        <div class="field"><label for="c-a">Nati fino al</label><input id="c-a" type="number" value="${c?.anno_a ?? ''}"></div>
        <div class="field"><label for="c-ord">Ordine</label><input id="c-ord" type="number" value="${c?.ordine ?? categorie.length + 1}"></div>
      </div>
      <p class="hint">Gli anni servono a suggerire la categoria in automatico quando si iscrive un giocatore.</p>
      <div class="row-end"><button type="button" class="btn btn-ghost" data-chiudi>Annulla</button><button class="btn btn-primary">Salva</button></div></form>`, (m, chiudi) => {
    m.querySelector('#f-c').addEventListener('submit', async e => {
      e.preventDefault();
      const n = s => { const x = m.querySelector(s).value; return x === '' ? null : Number(x); };
      const dati = { nome: m.querySelector('#c-nome').value.trim(), descrizione: m.querySelector('#c-desc').value.trim() || null, anno_da: n('#c-da'), anno_a: n('#c-a'), ordine: n('#c-ord') || 0 };
      if (!dati.nome) return;
      try { c ? await q(sb.from('categorie').update(dati).eq('id', c.id)) : await q(sb.from('categorie').insert(dati)); chiudi(); await elencoCategorie(true); mostra(); } catch (ex) { toast(messaggioErrore(ex), 'error'); }
    });
  });
  $('#nuova-cat').addEventListener('click', () => formCat(null));
  $$('[data-modcat]', el).forEach(b => b.addEventListener('click', () => formCat(categorie.find(c => c.id === Number(b.dataset.modcat)))));
  $$('[data-delcat]', el).forEach(b => b.addEventListener('click', async () => {
    const c = categorie.find(x => x.id === Number(b.dataset.delcat));
    if (!await conferma('Eliminare la categoria?', `"${esc(c.nome)}" si può eliminare solo se non ha iscrizioni o risultati.`, 'Elimina', true)) return;
    try { await q(sb.from('categorie').delete().eq('id', c.id)); await elencoCategorie(true); mostra(); } catch (ex) { toast(/foreign key/i.test(ex.message) ? 'Ci sono iscrizioni o risultati in questa categoria.' : messaggioErrore(ex), 'error'); }
  }));
}
