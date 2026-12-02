import { sb, q, sessione, elencoSocieta, elencoCategorie, nomiPubblici, impostazioni } from '../db.js';
import { esc, organizzatrici, dataParti, dataLunga, dataBreve, statoChip, iscrizioniAperte, testoChiusura, caricamento, vuoto, oggiISO, $, $$ } from '../ui.js';
import { NOME_CIRCUITO, STAGIONE, SOCIETA_PROMOTRICE, EMAIL_CONTATTO } from '../config.js';
import { renderGara } from './gara.js';
import { TABELLA_PUNTI, PUNTI_PARTECIPAZIONE } from '../torneo.js';

/** Categorie della tappa con il loro orario, ordinate per orario. */
export function categorieTappa(t, categorie) {
  return (t.tappe_categorie || []).map(tc => { const c = categorie.find(x => x.id === tc.categoria_id); return c && { ...c, ora: tc.ora }; })
    .filter(Boolean).sort((a, b) => (a.ora || '99').localeCompare(b.ora || '99') || a.ordine - b.ordine);
}
export const euro = n => `${Number(n).toLocaleString('it-IT', { minimumFractionDigits: Number(n) % 1 ? 2 : 0 })} €`;
export function linkContatto(c) {
  const v = String(c).trim();
  if (/^\S+@\S+\.\S+$/.test(v)) return `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
  if (/^[+\d][\d\s]{6,}$/.test(v)) return `<a href="tel:${esc(v.replace(/\s/g, ''))}">${esc(v)}</a>`;
  return esc(v);
}

async function caricaTappe() {
  return q(sb.from('tappe').select('*, tappe_categorie(categoria_id, ora), organizzatore:societa_organizzatrice_id(nome)').order('data'));
}

function cardTappa(t, categorie) {
  const d = dataParti(t.data);
  const cats = categorieTappa(t, categorie);
  return `
    <a class="tappa-card" href="#tappa-${t.id}">
      <div class="tappa-data" aria-hidden="true">
        <span class="g">${d.giorno}</span><span class="m">${d.mese}</span><span class="a">${d.anno}</span>
      </div>
      <div class="tappa-info">
        <div class="tappa-top">${t.numero_prova ? `<span class="prova">${t.numero_prova}ª prova</span>` : ''}${statoChip(t)}</div>
        <h3>${esc(t.titolo)}</h3>
        <p class="meta">${esc(dataLunga(t.data))}${t.scadenza_iscrizioni && iscrizioniAperte(t) ? ` · iscrizioni entro ${esc(dataBreve(t.scadenza_iscrizioni))}` : ''}</p>
        <p class="meta">📍 ${esc([t.luogo, t.indirizzo].filter(Boolean).join(', ') || 'Luogo da definire')}</p>
        ${t.organizzatore?.nome ? `<p class="meta">Organizza ${esc(t.organizzatore.nome)}</p>` : ''}
        ${cats.length ? `<p class="cats">${cats.map(c => `<span class="tag">${c.ora ? `<b>${esc(c.ora)}</b> ` : ''}${esc(c.nome)}</span>`).join('')}</p>` : ''}
      </div>
      ${t.locandina_url && !/\.pdf$/i.test(t.locandina_url) ? `<img class="tappa-thumb" src="${esc(t.locandina_url)}" alt="Locandina ${esc(t.titolo)}" loading="lazy">` : ''}
    </a>`;
}

export async function home(app, _id, annullato) {
  app.innerHTML = `
    <section class="hero">
      <div class="wrap"><div class="hero-inner">
        <div class="hero-text">
          <div class="hero-brand">
            <img class="hero-logo" src="assets/logo.png" alt="Logo Prime Racchette Grand Prix" width="168" height="168">
            <div>
              <span class="eyebrow">Circuito giovanile di tennistavolo</span>
              <h1>${esc(NOME_CIRCUITO)}</h1>
            </div>
          </div>
          <p class="lead">Tornei di tennistavolo per ragazze e ragazzi che stanno iniziando: la prima esperienza di gara, contro avversari del proprio livello, in un ambiente sereno.</p>
          <div class="hero-cta">
            <a class="btn btn-lg" href="${sessione.user ? '#area' : '#registrati'}">Iscrivi un giocatore <span aria-hidden="true">→</span></a>
            <a class="btn btn-ghost-light btn-lg" href="#tappe">Calendario</a>
          </div>
          <p style="margin:26px 0 0"><span class="hero-season">Stagione ${esc(STAGIONE)}</span></p>
        </div>
        <div class="hero-next" id="prossima">${caricamento()}</div>
      </div></div>
    </section>

    <section class="wrap org-section" id="org-section" hidden>
      <span class="eyebrow-dark">Organizzato da</span>
      <div class="org-grid" id="org-grid"></div>
    </section>

    <section class="wrap section">
      <div class="section-head">
        <h2>Calendario delle tappe</h2>
        <a href="#tappe" class="link-arrow">Tutte le tappe →</a>
      </div>
      <div id="lista-tappe" class="tappe-list">${caricamento()}</div>
    </section>

    <section class="band">
      <div class="wrap section">
        <h2 id="passi-titolo">Come iscrivere un giocatore</h2>
        <ol class="steps" id="passi"></ol>
        <p class="muted passi-nota" id="passi-nota"></p>
      </div>
    </section>

    <section class="wrap section two-col">
      <div>
        <h2>Chi può giocare</h2>
        <p>Il circuito è per chi non ha ancora esperienza di tornei ufficiali, o partecipa poco alle gare FITeT e CSI.</p>
        <p>Possono giocare i ragazzi <strong>non tesserati FITeT</strong> e i <strong>tesserati fuori quadro</strong>. Chi ha una classifica FITeT non può partecipare.</p>
        <p>In ogni tappa si gioca prima a gironi, poi a tabellone a eliminazione diretta: così tutti fanno diverse partite. I punti di ogni prova formano la classifica del Grand Prix, premiata a fine circuito.</p>
        <a class="btn btn-ghost" href="#regolamento">Leggi il regolamento</a>
      </div>
      <div class="card">
        <span class="eyebrow-dark">Società partecipanti</span>
        <ul class="plain-list" id="lista-societa"><li class="muted">Caricamento…</li></ul>
        <p class="muted">Informazioni: <span class="selectable">${esc(EMAIL_CONTATTO)}</span></p>
      </div>
    </section>`;

  const [tappe, categorie, societa, imp] = await Promise.all([caricaTappe(), elencoCategorie(), elencoSocieta(), impostazioni()]);
  if (annullato()) return;
  const passi = [
    ['Crea un account', 'Registrati come genitore/tutore o giocatore con la tua email: ci vuole un minuto.'],
    ['Inserisci i dati del giocatore', 'Nome, cognome, anno di nascita, società in cui gioca e situazione FITeT. Lo fai una volta sola, vale per tutta la stagione.'],
    imp.solo_societa
      ? ['La società lo iscrive alle tappe', 'Il responsabile della sua società vede i dati e lo iscrive alle prove, entro la chiusura delle iscrizioni.']
      : ['Iscrivilo alle tappe', 'Scegli a quali prove partecipa, entro la chiusura delle iscrizioni. La categoria viene proposta in base all\'anno di nascita.'],
  ];
  $('#passi').innerHTML = passi.map(([t, d]) => `<li><strong>${t}</strong><span>${d}</span></li>`).join('');
  $('#passi-nota').innerHTML = 'Sei il responsabile di una società? Registrati come responsabile: potrai iscrivere tutti i tuoi giocatori dallo stesso account.';
  const oggi = oggiISO();
  const future = tappe.filter(t => t.data >= oggi);
  const prossima = future[0];
  const org = organizzatrici(societa);
  if (org.length) {
    $('#org-grid').innerHTML = org.map(s => `
      <div class="org-card">
        ${s.logo_url ? `<span class="org-logo"><img src="${esc(s.logo_url)}" alt="Logo ${esc(s.nome)}" loading="lazy"></span>` : ''}
        <span class="org-name">${esc(s.nome)}</span>
      </div>`).join('');
    $('#org-section').hidden = false;
  }
  // oltre alle organizzatrici, solo le società che hanno almeno un giocatore iscritto a una tappa
  let conIscritti = new Set();
  try {
    const isc = await q(sb.from('iscrizioni').select('giocatore_id'));
    const ids = [...new Set(isc.map(i => i.giocatore_id))];
    if (ids.length) conIscritti = new Set((await q(sb.from('giocatori_pub').select('societa_id').in('id', ids))).map(g => g.societa_id));
  } catch { /* se non si legge, restano solo le organizzatrici */ }
  const altre = societa.filter(s => !s.organizzatrice && conIscritti.has(s.id)).sort((a, b) => a.nome.localeCompare(b.nome));
  const tutte = [...org, ...altre];
  $('#lista-societa').innerHTML = tutte.length
    ? tutte.map(s => `<li><span>${esc(s.nome)}</span></li>`).join('')
    : '<li class="muted">Elenco in aggiornamento</li>';
  $('#prossima').innerHTML = prossima ? (() => {
    const d = dataParti(prossima.data);
    return `
      <p class="eyebrow">Prossima tappa</p>
      <div class="next-date"><span>${d.giorno}</span><small>${d.meseLungo}<br>${d.anno}</small></div>
      <h2>${esc(prossima.titolo)}</h2>
      <p>${esc([prossima.luogo, prossima.indirizzo].filter(Boolean).join(', '))}</p>
      ${statoChip(prossima)}
      <a class="btn btn-light" href="#tappa-${prossima.id}">Dettagli della tappa</a>`;
  })() : `<p class="eyebrow">Prossima tappa</p><h2>Date in arrivo</h2><p>Stiamo definendo il calendario della stagione: torna a trovarci presto.</p>`;

  const daMostrare = future.length ? future.slice(0, 4) : tappe.slice(-4);
  $('#lista-tappe').innerHTML = daMostrare.length
    ? daMostrare.map(t => cardTappa(t, categorie)).join('')
    : vuoto('Nessuna tappa in calendario', 'Le date della stagione verranno pubblicate qui appena confermate.');
}

export async function tappe(app, _id, annullato) {
  app.innerHTML = `<div class="wrap section"><h1>Tappe ${esc(STAGIONE)}</h1><div id="lista" class="tappe-list">${caricamento()}</div></div>`;
  const [lista, categorie] = await Promise.all([caricaTappe(), elencoCategorie()]);
  if (annullato()) return;
  const oggi = oggiISO();
  const future = lista.filter(t => t.data >= oggi), passate = lista.filter(t => t.data < oggi).reverse();
  $('#lista').innerHTML = lista.length ? `
    ${future.length ? future.map(t => cardTappa(t, categorie)).join('') : ''}
    ${passate.length ? `<h2 class="sub">Tappe giocate</h2>${passate.map(t => cardTappa(t, categorie)).join('')}` : ''}`
    : vuoto('Nessuna tappa in calendario', 'Le date verranno pubblicate qui appena confermate.');
}

export async function tappa(app, id, annullato) {
  app.innerHTML = `<div class="wrap section">${caricamento()}</div>`;
  const t = await q(sb.from('tappe').select('*, tappe_categorie(categoria_id, ora), organizzatore:societa_organizzatrice_id(nome)').eq('id', id).maybeSingle());
  if (annullato()) return;
  if (!t) { app.innerHTML = `<div class="wrap section">${vuoto('Tappa non trovata', 'Forse è stata rimossa.', '<a class="btn btn-primary" href="#tappe">Vedi tutte le tappe</a>')}</div>`; return; }
  const [categorie, iscrizioni] = await Promise.all([
    elencoCategorie(),
    q(sb.from('iscrizioni').select('id, giocatore_id, categoria_id').eq('tappa_id', id)),
  ]);
  if (annullato()) return;
  const cats = categorieTappa(t, categorie);
  const imp = await impostazioni();
  if (annullato()) return;
  const aperte = iscrizioniAperte(t);
  const isPdf = t.locandina_url && /\.pdf$/i.test(t.locandina_url);
  const mappa = t.indirizzo ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.indirizzo)}` : null;
  const haGara = ['in_corso', 'conclusa'].includes(t.stato);

  app.innerHTML = `
    <section class="tappa-hero">
      <div class="wrap"><div class="tappa-hero-inner">
        <div>
          <a href="#tappe" class="back">← Tutte le tappe</a>
          <div class="tappa-top">${statoChip(t)}</div>
          <h1>${esc(t.titolo)}</h1>
          <dl class="facts">
            <div><dt>Data</dt><dd>${esc(dataLunga(t.data))}${t.ora_inizio ? ` · apertura palestra ore ${esc(t.ora_inizio)}` : ''}</dd></div>
            ${t.luogo ? `<div><dt>Luogo</dt><dd>${esc(t.luogo)}</dd></div>` : ''}
            ${t.indirizzo ? `<div><dt>Indirizzo</dt><dd>${esc(t.indirizzo)} · <a href="${mappa}" target="_blank" rel="noopener">Apri mappa</a></dd></div>` : ''}
            ${t.organizzatore?.nome ? `<div><dt>Organizza</dt><dd>${esc(t.organizzatore.nome)}</dd></div>` : ''}
            ${t.scadenza_iscrizioni ? `<div><dt>Chiusura iscrizioni</dt><dd>${esc(dataLunga(t.scadenza_iscrizioni))}</dd></div>` : ''}
            ${t.quota != null ? `<div><dt>Quota</dt><dd>${esc(euro(t.quota))} a giocatore</dd></div>` : ''}
            ${t.premi ? `<div><dt>Premi</dt><dd>${esc(t.premi)}</dd></div>` : ''}
            <div><dt>Formula</dt><dd>Gironi, poi tabellone · partite al meglio dei ${t.set_vincenti * 2 - 1} set</dd></div>
          </dl>
          ${cats.length ? `<ul class="orari">${cats.map(c => `<li><span class="ora">${c.ora ? esc(c.ora) : '—'}</span><span><strong>${esc(c.nome)}</strong><small>${esc(c.descrizione || '')}</small></span></li>`).join('')}</ul>` : ''}
          <p class="note">Aperto ai non tesserati FITeT e ai tesserati fuori quadro${imp.data_classifica ? ` (fa testo la classifica al ${esc(dataLunga(imp.data_classifica).replace(/^\S+ /, ''))})` : ''}. Non possono partecipare gli atleti con classifica FITeT.</p>
          ${t.pagamento ? `<p class="note"><strong>Pagamento.</strong> <span class="selectable">${esc(t.pagamento)}</span></p>` : ''}
          ${t.note ? `<p class="note">${esc(t.note)}</p>` : ''}
          ${t.contatto ? `<p class="note">Informazioni: <span class="selectable">${linkContatto(t.contatto)}</span></p>` : ''}
          ${testoChiusura(t) ? `<p class="chiusura">${esc(testoChiusura(t))}${aperte && imp.solo_societa ? ' A iscrivere i giocatori sono i responsabili delle società.' : ''}</p>` : ''}
          <div class="hero-cta">
            ${aperte ? `<a class="btn btn-lg" href="${sessione.user ? '#area' : '#accedi'}">${imp.solo_societa ? 'Iscrivi i tuoi giocatori' : 'Iscrivi un giocatore'}</a>` : ''}
            ${isPdf ? `<a class="btn btn-ghost" href="${esc(t.locandina_url)}" target="_blank" rel="noopener">Apri la locandina (PDF)</a>` : ''}
            ${!t.locandina_url ? `<a class="btn btn-ghost" href="#locandina-${t.id}">Locandina da stampare o condividere</a>` : ''}
          </div>
          <div class="mini-azioni">
            ${t.stato !== 'conclusa' ? '<button class="link-btn" id="ics">📅 Aggiungi al calendario</button>' : ''}
            <button class="link-btn" id="condividi">↗ Condividi</button>
          </div>
        </div>
        ${t.locandina_url && !isPdf ? `<a class="locandina" href="${esc(t.locandina_url)}" target="_blank" rel="noopener"><img src="${esc(t.locandina_url)}" alt="Locandina ${esc(t.titolo)}"></a>` : ''}
      </div></div>
    </section>
    <div class="wrap section">
      <div class="tabs" role="tablist">
        ${haGara ? '<button role="tab" class="tab" data-tab="gara">Gironi e tabellone</button>' : ''}
        <button role="tab" class="tab" data-tab="iscritti">Iscritti (${iscrizioni.length})</button>
        ${t.stato === 'conclusa' ? '<button role="tab" class="tab" data-tab="risultati">Risultati</button>' : ''}
      </div>
      <div id="tab-body"></div>
    </div>`;

  const mostra = async nome => {
    $$('.tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === nome)));
    const body = $('#tab-body');
    if (nome === 'iscritti') await tabIscritti(body, iscrizioni, cats);
    if (nome === 'gara') await tabGara(body, t, cats);
    if (nome === 'risultati') await tabRisultati(body, t, cats);
  };
  $$('.tab').forEach(b => b.addEventListener('click', () => mostra(b.dataset.tab)));
  mostra(t.stato === 'conclusa' ? 'risultati' : haGara ? 'gara' : 'iscritti');

  $('#ics')?.addEventListener('click', () => scaricaIcs(t, cats));
  $('#condividi').addEventListener('click', async () => {
    const url = location.href;
    const testo = `${NOME_CIRCUITO} · ${t.titolo} · ${dataLunga(t.data)}${t.luogo ? ` · ${t.luogo}` : ''}`;
    if (navigator.share) { try { await navigator.share({ title: t.titolo, text: testo, url }); } catch { /* annullato */ } return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${testo}\n${url}`)}`, '_blank', 'noopener');
  });
}

/** File .ics per aggiungere la tappa al calendario del telefono. */
function scaricaIcs(t, cats) {
  const d = t.data.replace(/-/g, '');
  const ora = (t.ora_inizio || cats.find(c => c.ora)?.ora || '').replace(':', '');
  const inizio = ora ? `DTSTART;TZID=Europe/Rome:${d}T${ora}00` : `DTSTART;VALUE=DATE:${d}`;
  const ultima = cats.map(c => c.ora).filter(Boolean).sort().pop();
  const fine = ora ? `DTEND;TZID=Europe/Rome:${d}T${String(Math.min(23, Number((ultima || t.ora_inizio).slice(0, 2)) + 3)).padStart(2, '0')}0000` : '';
  const piega = x => String(x || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const desc = [cats.map(c => `${c.ora || ''} ${c.nome}`.trim()).join(' · '), t.ora_inizio ? `Apertura palestra ${t.ora_inizio}` : '', location.href].filter(Boolean).join('\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Prime Racchette//IT', 'BEGIN:VEVENT', `UID:tappa-${t.id}@prime-racchette`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, inizio, fine, `SUMMARY:${piega(`${NOME_CIRCUITO} – ${t.titolo}`)}`,
    `LOCATION:${piega([t.luogo, t.indirizzo].filter(Boolean).join(', '))}`, `DESCRIPTION:${piega(desc)}`, 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `prime-racchette-${t.data}.ics`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

async function tabIscritti(body, iscrizioni, cats) {
  if (!iscrizioni.length) { body.innerHTML = vuoto('Ancora nessun iscritto', 'Gli iscritti compariranno qui con nome e iniziale del cognome.'); return; }
  body.innerHTML = caricamento();
  const [nomi, societa] = await Promise.all([nomiPubblici(iscrizioni.map(i => i.giocatore_id)), elencoSocieta()]);
  const nomeSoc = id => societa.find(s => s.id === id)?.nome || '';
  body.innerHTML = `<div class="grid-cats">${cats.map(c => {
    const lista = iscrizioni.filter(i => i.categoria_id === c.id).map(i => nomi[i.giocatore_id]).filter(Boolean)
      .sort((a, b) => a.nome_pubblico.localeCompare(b.nome_pubblico));
    return `<div class="card">
      <h3>${esc(c.nome)} <span class="count">${lista.length}</span></h3>
      ${lista.length ? `<ul class="plain-list">${lista.map(g => `<li><span>${esc(g.nome_pubblico)}</span><small>${esc(nomeSoc(g.societa_id))}</small></li>`).join('')}</ul>` : '<p class="muted">Nessun iscritto</p>'}
    </div>`;
  }).join('')}</div>`;
}

async function tabGara(body, t, cats) {
  body.innerHTML = `
    <div class="toolbar">
      <label class="inline-field" for="gara-cat">Categoria
        <select id="gara-cat">${cats.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select>
      </label>
      <button class="btn btn-ghost btn-sm" id="gara-agg">Aggiorna risultati</button>
    </div>
    <div id="gara"></div>`;
  const disegna = () => renderGara($('#gara'), t, Number($('#gara-cat').value), { admin: false });
  $('#gara-cat').addEventListener('change', disegna);
  $('#gara-agg').addEventListener('click', disegna);
  if (cats.length) await disegna(); else $('#gara').innerHTML = vuoto('Nessuna categoria per questa tappa');
}

async function tabRisultati(body, t, cats) {
  body.innerHTML = caricamento();
  const ris = await q(sb.from('risultati').select('*').eq('tappa_id', t.id).order('piazzamento'));
  const [nomi, societa] = await Promise.all([nomiPubblici(ris.map(r => r.giocatore_id)), elencoSocieta()]);
  const nomeSoc = id => societa.find(s => s.id === id)?.nome || '';
  body.innerHTML = ris.length ? `<div class="grid-cats">${cats.map(c => {
    const righe = ris.filter(r => r.categoria_id === c.id);
    return `<div class="card"><h3>${esc(c.nome)}</h3>${righe.length ? `
      <table class="table compact"><thead><tr><th>Pos.</th><th>Giocatore</th><th class="num">Punti</th></tr></thead><tbody>
      ${righe.map(r => `<tr class="${r.piazzamento <= 3 ? 'podio p' + r.piazzamento : ''}"><td class="num">${r.piazzamento}°</td><td>${esc(nomi[r.giocatore_id]?.nome_pubblico || '')}<small class="block muted">${esc(nomeSoc(nomi[r.giocatore_id]?.societa_id))}</small></td><td class="num">${r.punti}</td></tr>`).join('')}
      </tbody></table>` : '<p class="muted">Risultati non ancora pubblicati</p>'}</div>`;
  }).join('')}</div>` : vuoto('Risultati non ancora pubblicati');
}

export async function classifica(app, _id, annullato) {
  app.innerHTML = `<div class="wrap section"><h1>Classifica Grand Prix</h1><p class="lead-dark">Somma dei punti conquistati in tutte le prove ${esc(STAGIONE)}. I risultati completi di ogni prova sono nella pagina della tappa.</p><div id="cl">${caricamento()}</div></div>`;
  const [ris, categorie, societa, tappeL] = await Promise.all([
    q(sb.from('risultati').select('*')), elencoCategorie(), elencoSocieta(), caricaTappe(),
  ]);
  if (annullato()) return;
  const el = $('#cl');
  if (!ris.length) { el.innerHTML = vuoto('La classifica è ancora vuota', 'Si aggiornerà dopo la prima tappa conclusa.'); return; }
  const nomi = await nomiPubblici(ris.map(r => r.giocatore_id));
  if (annullato()) return;
  const catConRis = categorie.filter(c => ris.some(r => r.categoria_id === c.id));
  const tappeConRis = tappeL.filter(t => ris.some(r => r.tappa_id === t.id));
  el.innerHTML = `
    <div class="tabs" role="tablist">${catConRis.map((c, i) => `<button role="tab" class="tab" data-cat="${c.id}" aria-selected="${i === 0}">${esc(c.nome)}</button>`).join('')}</div>
    <div id="cl-body"></div>`;
  const disegna = catId => {
    $$('.tab', el).forEach(b => b.setAttribute('aria-selected', String(Number(b.dataset.cat) === catId)));
    const per = {};
    for (const r of ris.filter(r => r.categoria_id === catId)) {
      per[r.giocatore_id] ??= { id: r.giocatore_id, tot: 0, tappe: {} };
      per[r.giocatore_id].tot += r.punti;
      per[r.giocatore_id].tappe[r.tappa_id] = r;
    }
    const righe = Object.values(per).filter(r => r.tot > 0).sort((a, b) => b.tot - a.tot);
    let pos = 0, prec = null;
    righe.forEach((r, i) => { if (r.tot !== prec) { pos = i + 1; prec = r.tot; } r.pos = pos; });
    $('#cl-body').innerHTML = `<div class="table-scroll"><table class="table">
      <thead><tr><th class="num">#</th><th>Giocatore</th><th>Società</th>${tappeConRis.map(t => `<th class="num" title="${esc(t.titolo)}"><a href="#tappa-${t.id}">${t.numero_prova ? `${t.numero_prova}ª` : esc(dataBreve(t.data).split(' ').slice(0, 2).join(' '))}</a></th>`).join('')}<th class="num">Totale</th></tr></thead>
      <tbody>${righe.map(r => {
        const g = nomi[r.id];
        return `<tr class="${r.pos <= 3 ? 'podio p' + r.pos : ''}"><td class="num">${r.pos}</td><td><strong>${esc(g?.nome_pubblico || '')}</strong></td><td class="muted">${esc(societa.find(s => s.id === g?.societa_id)?.nome || '')}</td>
          ${tappeConRis.map(t => `<td class="num">${r.tappe[t.id] ? r.tappe[t.id].punti : '<span class="muted">–</span>'}</td>`).join('')}
          <td class="num"><strong>${r.tot}</strong></td></tr>`;
      }).join('')}</tbody></table></div>`;
  };
  $$('.tab', el).forEach(b => b.addEventListener('click', () => disegna(Number(b.dataset.cat))));
  disegna(catConRis[0].id);
}

export async function regolamento(app) {
  const [categorie, imp] = await Promise.all([elencoCategorie(), impostazioni()]);
  const dataCl = imp.data_classifica ? dataLunga(imp.data_classifica).replace(/^\S+ /, '') : null;
  const tab = (Array.isArray(imp.tabella_punti) && imp.tabella_punti.length ? imp.tabella_punti : TABELLA_PUNTI).slice().sort((a, b) => a.fino - b.fino);
  const partecip = imp.punti_partecipazione ?? PUNTI_PARTECIPAZIONE;
  const fasce = tab.map((r, i) => {
    const da = i === 0 ? 1 : tab[i - 1].fino + 1;
    return `<tr><td>${da === r.fino ? `${da}°` : `${da}°–${r.fino}°`}</td><td class="num">${r.punti}</td></tr>`;
  }).join('');
  app.innerHTML = `
    <div class="wrap section prose">
      <h1>Regolamento</h1>
            <h2>Chi può partecipare</h2>
      <p>Il circuito è riservato ai ragazzi che si avvicinano al tennistavolo e non hanno ancora esperienza di tornei ufficiali, o partecipano poco alle gare FITeT o CSI.</p>
      <p>Possono partecipare gli atleti <strong>non tesserati FITeT</strong> e i <strong>tesserati FITeT fuori quadro</strong>. Non possono partecipare gli atleti con classifica FITeT.${dataCl ? ` Per tutte le prove fa testo la classifica aggiornata al <strong>${esc(dataCl)}</strong>.` : ''}</p>
      <p>Al momento dell'iscrizione si dichiara la situazione FITeT e, se tesserato, il numero di tessera; gli organizzatori la verificano prima della tappa.</p>
      <h2>Categorie</h2>
      <ul>${categorie.map(c => `<li><strong>${esc(c.nome)}</strong>${c.descrizione ? `: ${esc(c.descrizione)}` : ''}</li>`).join('')}</ul>
      <h2>Formula di gioco</h2>
      <p>Prima fase a gironi all'italiana da 3–4 giocatori. Ogni girone ha una <strong>testa di serie</strong> (★), scelta in base alla classifica del Grand Prix; gli altri ragazzi sono distribuiti in modo equilibrato, tenendo separati il più possibile i compagni della stessa società. L'organizzatore può correggere i gironi a mano.</p>
      <p>Il primo e il secondo di ogni girone accedono al <strong>tabellone</strong> a eliminazione diretta, grande quanto serve (8, 16, 32…). I primi dei gironi sono teste di serie: la 1 in alto, la 2 in basso e così via, e i bye toccano a loro; il secondo di un girone va nella metà opposta al primo dello stesso girone.</p>
      <p>Classifica del girone: vittorie; in caso di parità tra due giocatori conta lo scontro diretto; poi il quoziente set e il quoziente punti.</p>
      <p>Partite al <strong>meglio dei 5 set</strong> (vince chi ne vince 3). Set agli 11 punti: sul 10 pari si va ai vantaggi, fino a 2 punti di scarto.</p>
      <h2>Punti per il Grand Prix</h2>
      <p>In ogni prova prendono punti ${partecip ? 'tutti i partecipanti' : `i primi ${tab[tab.length - 1]?.fino || 8} classificati di ogni categoria`}. La classifica del Grand Prix è la somma dei punti di tutte le prove.</p>
      <table class="table compact narrow"><thead><tr><th>Piazzamento</th><th class="num">Punti</th></tr></thead><tbody>${fasce}
        ${partecip ? `<tr><td>Altri partecipanti</td><td class="num">${partecip}</td></tr>` : ''}</tbody></table>
      <p>Chi esce nello stesso turno è classificato in base a chi lo ha eliminato: perdere contro chi arriva più avanti vale di più.</p>
      ${imp.grand_prix ? `<h2>Premiazione del Grand Prix</h2><p>${esc(imp.grand_prix)} Per questo è consigliato partecipare al maggior numero possibile di prove.</p>` : ''}
      ${imp.premi_default ? `<h2>Premi di tappa</h2><p>${esc(imp.premi_default)}.</p>` : ''}
      <h2>Iscrizioni</h2>
      <p>Le iscrizioni si fanno online${imp.solo_societa ? ' dal responsabile della società' : ', dal genitore/tutore, dal giocatore o dal responsabile della società'}, entro la data di chiusura indicata per ogni tappa. Dopo la chiusura non si accettano nuove iscrizioni dal sito: per casi particolari contattare gli organizzatori. Fino alla chiusura è possibile ritirare un giocatore.</p>
      ${imp.quota_default != null ? `<p>La quota di iscrizione è di ${esc(euro(imp.quota_default))} a giocatore per tappa, salvo diversa indicazione. È preferibile che paghi la società in un'unica soluzione, in palestra o con bonifico: i dati sono nella pagina di ogni tappa.</p>` : ''}
      <p>Locandina e informazioni di ogni tappa sono pubblicate nella pagina della tappa.</p>
    </div>`;
}

export async function privacy(app) {
  app.innerHTML = `
    <div class="wrap section prose">
      <h1>Informativa privacy</h1>
      <h2>Titolare del trattamento</h2>
      <p>${esc(SOCIETA_PROMOTRICE)}, contatto: <span class="selectable">${esc(EMAIL_CONTATTO)}</span>.</p>
      <h2>Quali dati raccogliamo</h2>
      <p>Per chi crea un account: nome, cognome, email, telefono (facoltativo), ruolo e società. Per i giocatori: nome, cognome, anno di nascita, sesso, società di appartenenza. Se vuoi, anche il <strong>certificato medico</strong> sportivo del giocatore (file e data di scadenza), così non va richiesto a ogni tappa.</p>
      <h2>Perché</h2>
      <p>Per gestire le iscrizioni ai tornei del circuito, comporre gironi e tabelloni, pubblicare risultati e classifiche.</p>
      <h2>Cosa è pubblico</h2>
      <p>Sul sito compaiono solo il nome, l'iniziale del cognome e la società del giocatore. Cognome completo e anno di nascita sono visibili solo a chi ha iscritto il giocatore, al responsabile della sua società e agli organizzatori.</p>
      <h2>Certificati medici</h2>
      <p>Il certificato contiene dati sulla salute ed è conservato in un archivio privato, non pubblico. Lo vedono solo chi lo ha caricato, il responsabile della società del giocatore e gli organizzatori delle tappe a cui il giocatore è iscritto, per verificarne la validità. Il caricamento è facoltativo e il certificato si può eliminare in qualsiasi momento; viene cancellato alla scadenza della stagione o su richiesta.</p>
      <h2>Per quanto tempo</h2>
      <p>Per la durata della stagione e per l'archivio dei risultati. Puoi chiedere in ogni momento la modifica o la cancellazione dei dati scrivendo al contatto sopra.</p>
    </div>`;
}
