// Pannello organizzatori.
import { ultimoCert, statoCert, badgeCert, caricaCertificati, modaleCertificati } from '../certificati.js';
import { sb, q, sessione, isAdmin, puoOrganizzare, elencoSocieta, elencoCategorie, impostazioni, STATI_FITET } from '../db.js';
import { badgeFitet } from './area.js';
import { esc, organizzatrici, $, $$, toast, modale, conferma, caricamento, vuoto, dataBreve, statoChip, scaricaCSV, messaggioErrore, STATI_TAPPA } from '../ui.js';
import { renderGara } from './gara.js';

const SEZIONI = [
  ['tappe', 'Tappe'],
  ['iscrizioni', 'Iscrizioni'],
  ['gara', 'Giorno di gara'],
  ['account', 'Account', true],
  ['societa', 'Circuito', true],
];
const sezioni = () => SEZIONI.filter(([, , soloAdmin]) => !soloAdmin || isAdmin());
const stato = { sezione: 'tappe', tappaId: null };

export async function admin(app) {
  if (!sessione.user) { location.hash = '#accedi'; return; }
  if (!puoOrganizzare()) { app.innerHTML = `<div class="wrap section">${vuoto('Area riservata agli organizzatori', 'Qui entrano gli organizzatori del circuito e i responsabili delle società organizzatrici, dopo l\'abilitazione.', '<a class="btn btn-primary" href="#area">Vai ai tuoi giocatori</a>')}</div>`; return; }
  if (!sezioni().some(([k]) => k === stato.sezione)) stato.sezione = 'tappe';
  app.innerHTML = `
    <div class="wrap section">
      <h1>Organizzazione</h1>
      ${isAdmin() ? '' : '<p class="muted">Gestisci le tappe organizzate dalla tua società: dati e locandina, iscritti e presenze, gironi, tabelloni e risultati.</p>'}
      <div class="tabs admin-tabs" role="tablist">${sezioni().map(([k, t]) => `<button role="tab" class="tab" data-sez="${k}" aria-selected="${stato.sezione === k}">${t}</button>`).join('')}</div>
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
  const tappe = await q(sb.from('tappe').select('*, tappe_categorie(categoria_id, ora), organizzatore:societa_organizzatrice_id(nome)').order('data'));
  return isAdmin() ? tappe : tappe.filter(t => t.societa_organizzatrice_id && t.societa_organizzatrice_id === sessione.profilo?.societa_id);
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
    <div class="toolbar">${isAdmin() ? '<p class="muted">Le tappe in bozza sono visibili solo agli organizzatori.</p><button class="btn btn-primary" id="nuova-tappa">+ Nuova tappa</button>' : '<p class="muted">Le tappe della tua società. Per aggiungerne una nuova, chiedi agli organizzatori del circuito.</p>'}</div>
    ${tappe.length ? `<div class="table-scroll"><table class="table">
      <thead><tr><th>Data</th><th class="col-tappa">Tappa</th><th>Stato</th><th>Categorie</th><th class="num">Iscritti</th><th class="actions"><span class="sr-only">Azioni</span></th></tr></thead>
      <tbody>${tappe.map(t => `<tr>
        <td class="nowrap">${esc(dataBreve(t.data))}${t.scadenza_iscrizioni ? `<small class="block muted">iscr. entro ${esc(dataBreve(t.scadenza_iscrizioni))}</small>` : ''}</td>
        <td class="col-tappa"><strong>${esc(t.titolo)}</strong><small class="block muted">${esc([t.organizzatore?.nome, t.luogo].filter(Boolean).join(' · '))}</small></td>
        <td>${statoChip(t)}</td>
        <td>${[...(t.tappe_categorie || [])].sort((a, b) => (a.ora || '').localeCompare(b.ora || '')).map(tc => `<span class="nowrap">${tc.ora ? `<small class="muted">${esc(tc.ora)}</small> ` : ''}${esc(categorie.find(c => c.id === tc.categoria_id)?.nome || '')}</span>`).join('<br>') || '<span class="muted">nessuna</span>'}</td>
        <td class="num">${n(t.id)}</td>
        <td class="actions"><div class="acts">${t.stato === 'aperta' ? `<button class="btn btn-ghost btn-sm" data-stato="${t.id}:chiusa">Chiudi iscrizioni</button>` : t.stato === 'chiusa' ? `<button class="btn btn-ghost btn-sm" data-stato="${t.id}:aperta">Riapri iscrizioni</button>` : t.stato === 'bozza' ? `<button class="btn btn-ghost btn-sm" data-stato="${t.id}:aperta">Pubblica e apri</button>` : ''}<a class="btn btn-ghost btn-sm" href="#tappa-${t.id}">Apri</a><button class="btn btn-ghost btn-sm" data-mod="${t.id}">Modifica</button>${isAdmin() ? `<button class="btn btn-ghost btn-sm" data-dup="${t.id}" title="Crea una nuova tappa partendo da questa">Duplica</button>` : ''}<a class="btn btn-ghost btn-sm" href="#locandina-${t.id}" target="_blank" rel="noopener">Locandina</a>${isAdmin() ? `<button class="icon-btn danger" data-del="${t.id}" aria-label="Elimina ${esc(t.titolo)}" title="Elimina">✕</button>` : ''}</div></td>
      </tr>`).join('')}</tbody></table></div>` : vuoto('Nessuna tappa', isAdmin() ? 'Crea la prima tappa della stagione.' : 'Non ci sono ancora tappe assegnate alla tua società.')}`;
  $('#nuova-tappa')?.addEventListener('click', () => formTappa(null, categorie));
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
  $$('[data-dup]', el).forEach(b => b.addEventListener('click', () => formTappa(tappe.find(t => t.id === Number(b.dataset.dup)), categorie, true)));
  $$('[data-del]', el).forEach(b => b.addEventListener('click', async () => {
    const t = tappe.find(x => x.id === Number(b.dataset.del));
    if (!await conferma('Eliminare la tappa?', `"${esc(t.titolo)}" verrà eliminata con ${n(t.id)} iscrizioni, gironi, partite e risultati. Non si può annullare.`, 'Elimina tappa', true)) return;
    try { await q(sb.from('tappe').delete().eq('id', t.id)); toast('Tappa eliminata.'); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
}

async function formTappa(t, categorie, copia = false) {
  const [societa, imp] = await Promise.all([elencoSocieta(), impostazioni(true)]);
  const tc = new Map((t?.tappe_categorie || []).map(x => [x.categoria_id, x.ora || '']));
  const nuova = !t || copia;
  const ORE_STD = ['09:00', '12:00', '15:00'];
  if (!t) categorie.forEach((c, i) => tc.set(c.id, ORE_STD[i] || ''));
  const val = (k, d = '') => esc(t?.[k] ?? d);
  modale(copia ? 'Duplica tappa' : t ? 'Modifica tappa' : 'Nuova tappa', `
    <form id="f-t" novalidate>
      ${copia ? '<div class="alert alert-info">Copia di una tappa esistente: cambia data, luogo e organizzatore. Iscrizioni e risultati non vengono copiati.</div>' : ''}
      <h4 class="form-sec">Quando e dove</h4>
      <div class="grid-tit">
        <div class="field"><label for="t-num">Prova n°</label><input id="t-num" type="number" min="1" max="20" inputmode="numeric" value="${copia ? '' : val('numero_prova')}"></div>
        <div class="field"><label for="t-titolo">Titolo</label><input id="t-titolo" value="${copia ? '' : val('titolo')}" placeholder="es. 1ª prova – Limito" required></div>
      </div>
      <div class="grid-3">
        <div class="field"><label for="t-data">Data</label><input id="t-data" type="date" value="${copia ? '' : (t?.data || '')}" required></div>
        <div class="field"><label for="t-ora">Apertura palestra</label><input id="t-ora" type="time" value="${val('ora_inizio', '08:30')}"></div>
        <div class="field"><label for="t-scad">Chiusura iscrizioni</label><input id="t-scad" type="date" value="${copia ? '' : (t?.scadenza_iscrizioni || '')}"><small class="hint">Ultimo giorno utile</small></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="t-luogo">Luogo</label><input id="t-luogo" value="${val('luogo')}" placeholder="es. Palestra scuole medie Mosè Bianchi"></div>
        <div class="field"><label for="t-ind">Indirizzo</label><input id="t-ind" value="${val('indirizzo')}" placeholder="es. via Monza 93, Cernusco sul Naviglio"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="t-org">Società che organizza</label>
          <select id="t-org" ${isAdmin() ? '' : 'disabled'}><option value="">—</option>${organizzatrici(societa).concat(societa.filter(s => !s.organizzatrice)).map(s => `<option value="${s.id}" ${t?.societa_organizzatrice_id === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
        <div class="field"><label for="t-stato">Stato</label>
          <select id="t-stato">${Object.entries(STATI_TAPPA).map(([k, v]) => `<option value="${k}" ${((nuova ? 'bozza' : t?.stato) || 'bozza') === k ? 'selected' : ''}>${v.testo}</option>`).join('')}</select>
          <small class="hint">In bozza la vedono solo gli organizzatori</small></div>
      </div>

      <h4 class="form-sec">Categorie e orari</h4>
      <div class="cat-orari">${categorie.map(c => `
        <label class="cat-ora">
          <input type="checkbox" name="cat" value="${c.id}" ${tc.has(c.id) ? 'checked' : ''}>
          <span><strong>${esc(c.nome)}</strong><small>${esc(c.descrizione || '')}</small></span>
          <input type="time" data-ora="${c.id}" value="${esc(tc.get(c.id) || '')}" aria-label="Orario ${esc(c.nome)}">
        </label>`).join('')}</div>

      <h4 class="form-sec">Iscrizione e premi</h4>
      <div class="grid-2">
        <div class="field"><label for="t-quota">Quota di iscrizione (€)</label><input id="t-quota" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(t?.quota ?? imp.quota_default ?? '')}"></div>
        <div class="field"><label for="t-contatto">Contatto per informazioni</label><input id="t-contatto" value="${val('contatto')}" placeholder="email o telefono della società"></div>
      </div>
      <div class="field"><label for="t-pag">Pagamento</label><textarea id="t-pag" rows="2" placeholder="es. Pagamento della società in un'unica soluzione, in palestra o con bonifico. IBAN … Causale: Quota Prime Racchette + nome società">${esc(t?.pagamento ?? imp.pagamento_default ?? '')}</textarea></div>
      <div class="field"><label for="t-premi">Premi</label><input id="t-premi" value="${esc(t?.premi ?? imp.premi_default ?? '')}"></div>
      <div class="field"><label for="t-note">Altre note per le famiglie</label><textarea id="t-note" rows="2" placeholder="es. ingresso da via…, parcheggio, scarpe da ginnastica pulite">${val('note')}</textarea></div>

      <h4 class="form-sec">Gara</h4>
      <div class="grid-2">
        <div class="field"><label for="t-set">Partite</label>
          <select id="t-set"><option value="3" ${t?.set_vincenti !== 2 ? 'selected' : ''}>Al meglio dei 5 set (3 su 5)</option><option value="2" ${t?.set_vincenti === 2 ? 'selected' : ''}>Al meglio dei 3 set</option></select></div>
        <div class="field"><label for="t-qual">Qualificati per girone</label>
          <select id="t-qual">${[1, 2, 3].map(x => `<option ${(t?.qualificati_per_girone || 2) === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label for="t-loc">Locandina <span class="opt">immagine o PDF, facoltativa</span></label>
        <input id="t-loc" type="file" accept="image/*,application/pdf">
        <small class="hint">${t?.locandina_url && !copia ? `Attuale: <a href="${esc(t.locandina_url)}" target="_blank" rel="noopener">apri</a> · <label class="check inline"><input type="checkbox" id="t-loc-del"> rimuovi</label> · ` : ''}Se non la carichi, il sito ne genera una da stampare con i dati qui sopra.</small>
      </div>
      <p class="form-error" id="t-err" role="alert" hidden></p>
      <div class="row-end"><button type="button" class="btn btn-ghost" data-chiudi>Annulla</button><button type="submit" class="btn btn-primary">${nuova ? 'Crea tappa' : 'Salva tappa'}</button></div>
    </form>`, (el, chiudi) => {
    // spuntare/togliere la categoria abilita l'orario
    const sync = () => el.querySelectorAll('input[name=cat]').forEach(cb => { el.querySelector(`[data-ora="${cb.value}"]`).disabled = !cb.checked; });
    el.querySelectorAll('input[name=cat]').forEach(cb => cb.addEventListener('change', sync)); sync();
    // titolo proposto da numero prova + luogo
    const tit = el.querySelector('#t-titolo');
    const proponi = () => {
      if (tit.dataset.toccato) return;
      const n = el.querySelector('#t-num').value, org = el.querySelector('#t-org');
      const citta = societa.find(s => s.id === Number(org.value))?.citta?.replace(/\s*\(.*\)$/, '');
      if (n || citta) tit.value = [n ? `${n}ª prova` : 'Prova', citta].filter(Boolean).join(' – ');
    };
    tit.addEventListener('input', () => { tit.dataset.toccato = '1'; });
    if (tit.value) tit.dataset.toccato = '1';
    el.querySelector('#t-num').addEventListener('input', proponi);
    el.querySelector('#t-org').addEventListener('change', proponi);

    el.querySelector('#f-t').addEventListener('submit', async e => {
      e.preventDefault();
      const v = id => el.querySelector(id).value.trim();
      const err = el.querySelector('#t-err');
      const errore = m => { err.textContent = m; err.hidden = false; };
      if (!v('#t-titolo') || !v('#t-data')) return errore('Titolo e data sono obbligatori.');
      if (v('#t-scad') && v('#t-scad') > v('#t-data')) return errore('La chiusura iscrizioni deve essere prima della data della tappa.');
      const btn = el.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'Salvataggio…';
      try {
        const dati = {
          titolo: v('#t-titolo'), numero_prova: Number(v('#t-num')) || null, data: v('#t-data'), ora_inizio: v('#t-ora') || null,
          scadenza_iscrizioni: v('#t-scad') || null, luogo: v('#t-luogo') || null, indirizzo: v('#t-ind') || null,
          societa_organizzatrice_id: Number(v('#t-org')) || null, stato: v('#t-stato'),
          quota: v('#t-quota') === '' ? null : Number(v('#t-quota')), contatto: v('#t-contatto') || null,
          pagamento: v('#t-pag') || null, premi: v('#t-premi') || null, note: v('#t-note') || null,
          set_vincenti: Number(v('#t-set')), qualificati_per_girone: Number(v('#t-qual')),
        };
        if (copia) dati.locandina_url = null;
        if (el.querySelector('#t-loc-del')?.checked) dati.locandina_url = null;
        const salvata = !nuova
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
        const scelte = [...el.querySelectorAll('input[name=cat]:checked')].map(i => ({ tappa_id: salvata.id, categoria_id: Number(i.value), ora: el.querySelector(`[data-ora="${i.value}"]`).value || null }));
        await q(sb.from('tappe_categorie').delete().eq('tappa_id', salvata.id));
        if (scelte.length) await q(sb.from('tappe_categorie').insert(scelte));
        chiudi();
        toast(nuova ? 'Tappa creata.' : 'Tappa aggiornata.');
        mostra();
      } catch (ex) {
        btn.disabled = false; btn.textContent = nuova ? 'Crea tappa' : 'Salva tappa';
        errore(messaggioErrore(ex));
      }
    });
  });
}

// ================= ISCRIZIONI =================
async function sezIscrizioni(el) {
  const [tappe, categorie, societa] = await Promise.all([tutteLeTappe(), elencoCategorie(), elencoSocieta()]);
  if (!tappe.length) { el.innerHTML = vuoto('Nessuna tappa', isAdmin() ? 'Crea prima una tappa.' : 'Non ci sono ancora tappe assegnate alla tua società.'); return; }
  el.innerHTML = `<div class="toolbar">${selettoreTappa(tappe)}<div class="row-wrap">${isAdmin() ? '<button class="btn btn-ghost btn-sm" id="agg-isc">+ Iscrivi un giocatore</button>' : ''}<button class="btn btn-ghost btn-sm" id="csv">Scarica elenco (CSV)</button></div></div><div id="isc-body">${caricamento()}</div>`;
  $('#sel-tappa').addEventListener('change', e => { stato.tappaId = Number(e.target.value); mostra(); });
  const tappa = tappe.find(t => t.id === stato.tappaId);
  const isc = await q(sb.from('iscrizioni').select('*, giocatore:giocatore_id(id, nome, cognome, anno_nascita, sesso, societa_id, stato_fitet, tessera_fitet, classifica_verificata)').eq('tappa_id', tappa.id));
  const certs = await caricaCertificati(isc.map(i => i.giocatore_id));
  const senzaCert = isc.filter(i => statoCert(ultimoCert(certs, i.giocatore_id), tappa.data) !== 'ok').length;
  const daVerificare = isc.filter(i => !i.giocatore?.classifica_verificata).length;
  const profili = await q(sb.from('profili').select('id, nome, cognome, ruolo'));
  const nomeSoc = id => societa.find(s => s.id === id)?.nome || '';
  const chi = id => { const p = profili.find(x => x.id === id); return p ? `${p.nome} ${p.cognome}`.trim() + (p.ruolo === 'responsabile' ? ' (resp.)' : '') : ''; };
  const cats = categorie.filter(c => (tappa.tappe_categorie || []).some(tc => tc.categoria_id === c.id) || isc.some(i => i.categoria_id === c.id));
  const body = $('#isc-body');
  body.innerHTML = (senzaCert ? `<div class="alert alert-warn">⚑ ${senzaCert === 1 ? '1 iscritto è' : `${senzaCert} iscritti sono`} senza certificato medico valido il giorno della tappa (segnalati in rosso).</div>` : '') + (daVerificare ? `<div class="alert alert-warn">${daVerificare === 1 ? '1 iscritto ha' : `${daVerificare} iscritti hanno`} la classifica FITeT ancora da verificare. Controlla sul sito federale (numero di tessera) e segna "Verifica".</div>` : '') + (isc.length ? cats.map(c => {
    const righe = isc.filter(i => i.categoria_id === c.id).sort((a, b) => (a.giocatore?.cognome || '').localeCompare(b.giocatore?.cognome || ''));
    const presenti = righe.filter(r => r.presente !== false).length;
    return `<section class="block">
      <h3>${esc(c.nome)} <span class="count">${righe.length} iscritti · ${presenti} presenti</span></h3>
      ${righe.length ? `<div class="table-scroll"><table class="table compact">
        <thead><tr><th>Giocatore</th><th class="num">Anno</th><th>Società</th><th>Classifica FITeT</th><th>Certificato medico</th><th>Iscritto da</th><th>Presenza</th><th class="actions"><span class="sr-only">Azioni</span></th></tr></thead>
        <tbody>${righe.map(r => `<tr>
          <td><strong>${esc(r.giocatore?.cognome)} ${esc(r.giocatore?.nome)}</strong></td>
          <td class="num">${r.giocatore?.anno_nascita || '–'}</td>
          <td>${esc(nomeSoc(r.giocatore?.societa_id))}</td>
          <td class="fitet-cell">${badgeFitet(r.giocatore || {})}${r.giocatore?.tessera_fitet ? `<small class="block muted selectable">Tess. ${esc(r.giocatore.tessera_fitet)}</small>` : ''}
            <button class="link-btn" data-fitet="${r.giocatore?.id}" title="Copia il nome e apre il portale FITeT">Cerca su FITeT ↗</button>
            ${isAdmin() ? `<button class="link-btn" data-verifica="${r.giocatore?.id}">${r.giocatore?.classifica_verificata ? 'Annulla verifica' : 'Verifica'}</button>` : ''}</td>
          <td>${badgeCert(ultimoCert(certs, r.giocatore_id), tappa.data)}${ultimoCert(certs, r.giocatore_id) ? ` <button class="link-btn" data-cert="${r.giocatore_id}">Apri</button>` : ''}</td>
          <td class="muted">${esc(chi(r.creato_da))}</td>
          <td><div class="seg" role="group" aria-label="Presenza">
            <button class="${r.presente === true ? 'on ok' : ''}" data-pres="${r.id}:true">Presente</button>
            <button class="${r.presente === false ? 'on no' : ''}" data-pres="${r.id}:false">Assente</button>
          </div></td>
          <td class="actions">${isAdmin() ? `<button class="icon-btn danger" data-rim="${r.id}" aria-label="Rimuovi iscrizione" title="Rimuovi iscrizione">✕</button>` : ''}</td>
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
  $$('[data-cert]', body).forEach(b => b.addEventListener('click', () => modaleCertificati(isc.find(i => i.giocatore_id === Number(b.dataset.cert)).giocatore, { puoModificare: isAdmin(), fatto: mostra })));
  $$('[data-fitet]', body).forEach(b => b.addEventListener('click', async () => {
    const g = isc.find(i => i.giocatore?.id === Number(b.dataset.fitet))?.giocatore;
    if (g) { try { await navigator.clipboard.writeText(`${g.cognome} ${g.nome}`); toast(`Copiato "${g.cognome} ${g.nome}": incollalo nella ricerca del portale.`); } catch { /* senza appunti si copia a mano */ } }
    window.open('https://portale.fitet.org', '_blank', 'noopener');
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
  $('#agg-isc')?.addEventListener('click', () => iscriviDaAdmin(tappa, cats, isc));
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
  if (!tappe.length) { el.innerHTML = vuoto('Nessuna tappa', isAdmin() ? 'Crea prima una tappa.' : 'Non ci sono ancora tappe assegnate alla tua società.'); return; }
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
    <p class="hint">Flusso: segna le presenze in Iscrizioni → componi i gironi (teste di serie e spostamenti a mano) → tocca una partita per inserire il punteggio → genera il tabellone → calcola risultati e punti. Il pubblico vede tutto in diretta dalla pagina della tappa.</p>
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
const RUOLI_PERSONA = [['genitore', 'Genitore/tutore o giocatore'], ['partecipante', 'Società partecipante'], ['organizzatrice', 'Società organizzatrice'], ['master', 'Master (tutto)']];
function ruoloPersona(p, societaOrganizzatrice) {
  if (p.ruolo === 'admin') return 'master';
  if (p.ruolo === 'responsabile') return societaOrganizzatrice ? 'organizzatrice' : 'partecipante';
  return 'genitore';
}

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
        <label class="choice"><input type="radio" name="chi-iscrive" value="true" ${imp.solo_societa ? 'checked' : ''}><span><strong>Solo i responsabili di società</strong><small>Genitori/tutori e giocatori possono inserire i dati, ma l'iscrizione la fa la società</small></span></label>
        <label class="choice"><input type="radio" name="chi-iscrive" value="false" ${imp.solo_societa ? '' : 'checked'}><span><strong>Società, genitori/tutori e giocatori</strong><small>Anche genitori/tutori e giocatori iscrivono direttamente</small></span></label>
      </div>
    </section>
    <section class="block">
      <h3>Responsabili da approvare <span class="count">${attesa.length}</span></h3>
      ${attesa.length ? `<div class="table-scroll"><table class="table compact"><tbody>${attesa.map(p => `<tr>
        <td><strong>${esc(p.nome)} ${esc(p.cognome)}</strong><small class="block muted selectable">${esc(p.email || '')}${p.telefono ? ' · ' + esc(p.telefono) : ''}</small></td>
        <td>${esc(nomeSoc(p.societa_id))}${societa.find(x => x.id === p.societa_id)?.organizzatrice ? '<small class="block muted">Società organizzatrice: potrà gestire le sue tappe e inserire i risultati</small>' : ''}</td>
        <td class="actions"><button class="btn btn-primary btn-sm" data-ok="${p.id}">Approva</button><button class="btn btn-ghost btn-sm" data-no="${p.id}">Rendi genitore/tutore</button></td>
      </tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nessuna richiesta in attesa.</p>'}
    </section>
    <section class="block">
      <h3>Persone e ruoli <span class="count">${profili.length}</span></h3>
      <p class="hint"><strong>Master</strong> fa tutto e gestisce tutte le tappe. <strong>Società organizzatrice</strong> gestisce le tappe della sua società. <strong>Società partecipante</strong> iscrive i propri giocatori. <strong>Genitore/tutore o giocatore</strong> inserisce e iscrive i suoi. Cambia il ruolo e premi Salva.</p>
      <input type="search" id="cerca-p" class="search" placeholder="Cerca per nome o email" aria-label="Cerca persona">
      <div class="table-scroll"><table class="table compact ruoli">
        <thead><tr><th>Persona</th><th>Ruolo</th><th>Società</th><th class="actions"><span class="sr-only">Azioni</span></th></tr></thead>
        <tbody>${profili.map(p => {
          const org = societa.find(x => x.id === p.societa_id)?.organizzatrice;
          const r = ruoloPersona(p, org);
          return `<tr data-p="${p.id}" data-cerca="${esc(`${p.nome} ${p.cognome} ${p.email || ''}`.toLowerCase())}">
          <td><strong>${esc(p.nome)} ${esc(p.cognome)}</strong>${p.id === sessione.user.id ? ' <small class="muted">tu</small>' : ''}<small class="block muted selectable">${esc(p.email || '')}</small>${r !== 'master' && r !== 'genitore' && !p.approvato ? '<span class="chip chip-warn">In attesa di approvazione</span>' : ''}</td>
          <td><select class="select-sm r-ruolo" aria-label="Ruolo di ${esc(p.nome)}">${RUOLI_PERSONA.map(([v, t]) => `<option value="${v}" ${v === r ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
          <td><select class="select-sm r-soc" aria-label="Società di ${esc(p.nome)}"></select></td>
          <td class="actions"><button class="btn btn-primary btn-sm r-salva" hidden>Salva</button></td></tr>`;
        }).join('')}</tbody>
      </table></div>
    </section>
    <section class="block">
      <h3>Master</h3>
      <p class="hint">Chi si registra con una di queste email diventa Master (accesso completo). Per chi è già registrato usa "Persone e ruoli" qui sopra.</p>
      <ul class="plain-list">${admins.map(a => `<li><span class="selectable">${esc(a.email)}</span>${a.email !== sessione.user.email ? `<button class="link-btn danger" data-rimadm="${esc(a.email)}">Rimuovi</button>` : '<small class="muted">tu</small>'}</li>`).join('')}</ul>
      <form id="f-adm" class="row-wrap"><label class="sr-only" for="adm-email">Email nuovo organizzatore</label><input id="adm-email" type="email" placeholder="email@esempio.it"><button class="btn btn-ghost btn-sm">Aggiungi Master</button></form>
    </section>`;
  $$('input[name=chi-iscrive]', el).forEach(r => r.addEventListener('change', async () => {
    try {
      await q(sb.from('impostazioni').update({ solo_societa: r.value === 'true' }).eq('id', 1));
      await impostazioni(true);
      toast(r.value === 'true' ? 'Ora iscrivono solo i responsabili di società.' : 'Ora possono iscrivere anche genitori/tutori e giocatori.');
    } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  // ---- ruoli
  const soloOrg = organizzatrici(societa);
  const riempiSoc = tr => {
    const ruolo = tr.querySelector('.r-ruolo').value, sel = tr.querySelector('.r-soc');
    const p = profili.find(x => x.id === tr.dataset.p);
    const lista = ruolo === 'organizzatrice' ? soloOrg : societa;
    const tieni = sel.value ? Number(sel.value) : p.societa_id;
    sel.hidden = ruolo === 'master';
    sel.innerHTML = `<option value="">${ruolo === 'genitore' ? 'Società (facoltativa)' : 'Scegli la società…'}</option>` + lista.map(x => `<option value="${x.id}" ${x.id === tieni ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
  };
  $$('tr[data-p]', el).forEach(tr => {
    riempiSoc(tr);
    const p = profili.find(x => x.id === tr.dataset.p);
    const iniziale = ruoloPersona(p, societa.find(x => x.id === p.societa_id)?.organizzatrice);
    const attesaApprov = iniziale !== 'master' && iniziale !== 'genitore' && !p.approvato;
    const salva = tr.querySelector('.r-salva');
    const cambiato = () => {
      const diverso = tr.querySelector('.r-ruolo').value !== iniziale || Number(tr.querySelector('.r-soc').value || 0) !== (p.societa_id || 0);
      salva.hidden = !(diverso || attesaApprov);
    };
    if (attesaApprov) { salva.hidden = false; salva.textContent = 'Approva'; }
    tr.querySelector('.r-ruolo').addEventListener('change', () => { riempiSoc(tr); salva.textContent = 'Salva'; cambiato(); });
    tr.querySelector('.r-soc').addEventListener('change', () => { salva.textContent = 'Salva'; cambiato(); });
    salva.addEventListener('click', async () => {
      const ruolo = tr.querySelector('.r-ruolo').value, soc = Number(tr.querySelector('.r-soc').value) || null;
      if ((ruolo === 'partecipante' || ruolo === 'organizzatrice') && !soc) { toast('Scegli la società.', 'error'); return; }
      if (p.id === sessione.user.id && ruolo !== 'master') { toast('Non puoi togliere il ruolo Master a te stesso: chiedilo a un altro Master.', 'error'); return; }
      const agg = ruolo === 'master' ? { ruolo: 'admin', approvato: true }
        : ruolo === 'genitore' ? { ruolo: 'genitore', approvato: true, societa_id: soc }
        : { ruolo: 'responsabile', approvato: true, societa_id: soc };
      try { await q(sb.from('profili').update(agg).eq('id', p.id)); toast(`Ruolo aggiornato: ${p.nome} ${p.cognome}.`); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
    });
  });
  $('#cerca-p', el)?.addEventListener('input', e => { const t = e.target.value.toLowerCase().trim(); $$('tr[data-p]', el).forEach(tr => { tr.hidden = !!t && !tr.dataset.cerca.includes(t); }); });
  $$('[data-ok]', el).forEach(b => b.addEventListener('click', async () => {
    try { await q(sb.from('profili').update({ approvato: true }).eq('id', b.dataset.ok)); toast('Responsabile approvato.'); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $$('[data-no]', el).forEach(b => b.addEventListener('click', async () => {
    try { await q(sb.from('profili').update({ ruolo: 'genitore', approvato: true }).eq('id', b.dataset.no)); toast('Account impostato come genitore.'); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $$('[data-rimadm]', el).forEach(b => b.addEventListener('click', async () => {
    if (!await conferma('Rimuovere l\'organizzatore?', `${esc(b.dataset.rimadm)} non potrà più registrarsi come organizzatore. Se ha già un account, cambia il ruolo dal pannello Supabase.`, 'Rimuovi', true)) return;
    try { await q(sb.from('admin_emails').delete().eq('email', b.dataset.rimadm)); mostra(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $('#f-adm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#adm-email').value.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) { toast('Scrivi un\'email valida.', 'error'); return; }
    try { await q(sb.from('admin_emails').insert({ email })); toast('Master aggiunto.'); mostra(); } catch (ex) { toast(messaggioErrore(ex), 'error'); }
  });
}

// ================= SOCIETÀ E CATEGORIE =================
// [30,24,18,18,13,13,13,13] <-> [{fino:1,punti:30},{fino:2,punti:24},{fino:4,punti:18},{fino:8,punti:13}]
function puntiInTesto(tab) {
  const t = (Array.isArray(tab) && tab.length ? tab : [{ fino: 1, punti: 30 }, { fino: 2, punti: 24 }, { fino: 4, punti: 18 }, { fino: 8, punti: 13 }]).slice().sort((a, b) => a.fino - b.fino);
  const out = []; let da = 1;
  for (const r of t) { for (let p = da; p <= r.fino; p++) out.push(r.punti); da = r.fino + 1; }
  return out.join(', ');
}
function testoInPunti(lista) {
  const tab = [];
  lista.forEach((pt, i) => { const ult = tab[tab.length - 1]; if (ult && ult.punti === pt) ult.fino = i + 1; else tab.push({ fino: i + 1, punti: pt }); });
  return tab;
}

async function sezSocieta(el) {
  const [societa, categorie, imp] = await Promise.all([elencoSocieta(true), elencoCategorie(true), impostazioni(true)]);
  el.innerHTML = `
    <form class="block" id="f-circ">
      <h3>Regole del circuito</h3>
      <p class="muted">Valgono per tutte le tappe. Quota, premi e pagamento sono i valori proposti quando crei una tappa nuova.</p>
      <div class="grid-2">
        <div class="field"><label for="ci-data">Classifica FITeT di riferimento al</label><input id="ci-data" type="date" value="${esc(imp.data_classifica || '')}"><small class="hint">Chi è classificato a questa data non può partecipare</small></div>
        <div class="field"><label for="ci-quota">Quota standard (€)</label><input id="ci-quota" type="number" min="0" step="0.5" value="${esc(imp.quota_default ?? '')}"></div>
      </div>
      <div class="field"><label for="ci-premi">Premi standard di tappa</label><input id="ci-premi" value="${esc(imp.premi_default || '')}"></div>
      <div class="field"><label for="ci-pag">Pagamento standard</label><textarea id="ci-pag" rows="2" placeholder="es. Pagamento della società in un'unica soluzione, in palestra o con bonifico">${esc(imp.pagamento_default || '')}</textarea><small class="hint">Ogni società organizzatrice può mettere il suo IBAN nella singola tappa.</small></div>
      <div class="grid-2">
        <div class="field"><label for="ci-punti">Punti Grand Prix per piazzamento</label><input id="ci-punti" value="${esc(puntiInTesto(imp.tabella_punti))}" inputmode="numeric"><small class="hint">Dal 1° in giù, separati da virgola. Es. "30, 24, 18, 18, 13, 13, 13, 13" = punti ai primi 8.</small></div>
        <div class="field"><label for="ci-part">Punti agli altri partecipanti</label><input id="ci-part" type="number" min="0" value="${esc(imp.punti_partecipazione ?? 0)}"><small class="hint">0 = solo i piazzati in tabella prendono punti</small></div>
      </div>
      <div class="field"><label for="ci-gp">Premiazione del Grand Prix</label><textarea id="ci-gp" rows="2">${esc(imp.grand_prix || '')}</textarea></div>
      <div class="row-end"><button class="btn btn-primary">Salva regole</button></div>
    </form>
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
  $('#f-circ').addEventListener('submit', async e => {
    e.preventDefault();
    const v = id => $(id).value.trim();
    const punti = v('#ci-punti').split(/[,;\s]+/).filter(Boolean).map(Number);
    if (!punti.length || punti.some(n => !Number.isInteger(n) || n < 0)) return toast('Scrivi i punti come numeri interi separati da virgola, es. 30, 24, 18, 18.', 'error');
    try {
      await q(sb.from('impostazioni').update({ data_classifica: v('#ci-data') || null, quota_default: v('#ci-quota') === '' ? null : Number(v('#ci-quota')), premi_default: v('#ci-premi') || null, pagamento_default: v('#ci-pag') || null, grand_prix: v('#ci-gp') || null, tabella_punti: testoInPunti(punti), punti_partecipazione: Number(v('#ci-part')) || 0 }).eq('id', 1));
      await impostazioni(true);
      toast('Regole salvate.');
    } catch (ex) { toast(messaggioErrore(ex), 'error'); }
  });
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
