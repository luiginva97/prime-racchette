import { sb, q, sessione, isAdmin, isResponsabile, puoOrganizzare, elencoSocieta, elencoCategorie, categoriaSuggerita, categoriaAmmessa, puoIscrivere, STATI_FITET } from '../db.js';
import { ultimoCert, statoCert, badgeCert, caricaCertificati, modaleCertificati } from '../certificati.js';
import { esc, $, $$, toast, modale, conferma, caricamento, vuoto, dataLunga, dataParti, iscrizioniAperte, messaggioErrore } from '../ui.js';

const RUOLI = { genitore: 'Genitore/tutore o giocatore', responsabile: 'Responsabile di società', admin: 'Master' };

export async function area(app, _id, annullato) {
  if (!sessione.user) { location.hash = '#accedi'; return; }
  app.innerHTML = `<div class="wrap section">${caricamento()}</div>`;
  const p = sessione.profilo || {};
  const [societa, categorie, giocatori, tappe, iscrive] = await Promise.all([
    elencoSocieta(), elencoCategorie(),
    q(sb.from('giocatori').select('*').order('cognome').order('nome')),
    q(sb.from('tappe').select('*, tappe_categorie(categoria_id)').in('stato', isAdmin() ? ['aperta', 'chiusa', 'in_corso'] : ['aperta']).order('data')),
    puoIscrivere(),
  ]);
  if (annullato()) return;
  const ids = giocatori.map(g => g.id);
  const iscrizioni = ids.length ? await q(sb.from('iscrizioni').select('*').in('giocatore_id', ids)) : [];
  const certs = await caricaCertificati(ids);
  if (annullato()) return;
  const nomeSoc = id => societa.find(s => s.id === id)?.nome || '—';

  const avvisi = [];
  if (p.ruolo === 'responsabile' && !p.approvato) avvisi.push(`<div class="alert alert-warn">Il tuo account di responsabile per <strong>${esc(nomeSoc(p.societa_id))}</strong> aspetta l'abilitazione degli organizzatori. ${iscrive ? 'Intanto puoi già inserire e iscrivere i giocatori che aggiungi tu.' : 'Intanto puoi inserire i giocatori: potrai iscriverli alle tappe appena un organizzatore ti abilita.'}</div>`);
  else if (!iscrive) avvisi.push(`<div class="alert alert-warn">Alle tappe iscrive la società. Inserisci qui i dati del giocatore: il responsabile della sua società li vedrà e potrà iscriverlo.</div>`);
  const daCompletare = giocatori.filter(g => !g.stato_fitet).length;
  if (daCompletare) avvisi.push(`<div class="alert alert-warn">${daCompletare === 1 ? 'Un giocatore non ha' : `${daCompletare} giocatori non hanno`} ancora la situazione FITeT: senza non si può iscrivere. Premi "Modifica" accanto al nome.</div>`);
  if (!p.societa_id && p.ruolo !== 'admin') avvisi.push(`<div class="alert alert-warn">Manca la tua società. <button class="link-btn" id="set-soc">Indicala ora</button></div>`);

  const senzaCert = giocatori.filter(g => statoCert(ultimoCert(certs, g.id)) !== 'ok');
  if (senzaCert.length) avvisi.push(`<div class="alert alert-warn">⚑ ${senzaCert.length === 1 ? `Per <strong>${esc(senzaCert[0].nome)} ${esc(senzaCert[0].cognome)}</strong> manca` : `Per ${senzaCert.length} giocatori manca`} il certificato medico valido. Caricalo una volta sola dalla colonna "Certificato medico": non servirà richiederlo a ogni tappa.</div>`);

  const tappeVisibili = tappe.filter(t => isAdmin() || iscrizioniAperte(t));

  const gen = p.ruolo === 'genitore';
  const lblAgg = gen ? '+ Aggiungi un giocatore' : '+ Aggiungi giocatore';
  app.innerHTML = `
    <div class="wrap section">
      <div class="area-head">
        <div>
          <p class="eyebrow-dark">${esc(RUOLI[p.ruolo] || '')}${p.societa_id ? ` · ${esc(nomeSoc(p.societa_id))}` : ''}</p>
          <h1>Ciao ${esc(p.nome || '')}</h1>
        </div>
        <div class="row-wrap">
          ${puoOrganizzare() ? '<a class="btn btn-ghost" href="#admin">⚙ Organizzazione</a>' : ''}
          <button class="btn btn-primary" id="nuovo-g">${lblAgg}</button>
        </div>
      </div>
      ${avvisi.join('')}

      <section class="block">
        <div class="section-head">
          <h2>${isResponsabile() ? `Giocatori di ${esc(nomeSoc(p.societa_id))}` : isAdmin() ? 'Tutti i giocatori' : gen ? 'I tuoi giocatori' : 'I tuoi giocatori'} <span class="count">${giocatori.length}</span></h2>
          ${giocatori.length > 8 ? '<input type="search" id="cerca-g" class="search" placeholder="Cerca per nome" aria-label="Cerca giocatore">' : ''}
        </div>
        <div id="lista-g">${giocatori.length ? tabellaGiocatori(giocatori, nomeSoc, categorie, certs) : (gen ? vuoto('Inserisci i dati del giocatore', 'Nome, cognome, anno di nascita, società e situazione FITeT. Lo fai una volta sola, poi lo iscrivi alle tappe qui sotto.', `<button class="btn btn-primary" data-nuovo>${lblAgg}</button>`) : vuoto('Ancora nessun giocatore', 'Inserisci i tuoi giocatori: lo fai una volta sola, poi li iscrivi a ogni tappa.', `<button class="btn btn-primary" data-nuovo>${lblAgg}</button>`))}</div>
      </section>

      <section class="block">
        <h2>Iscrizioni alle tappe</h2>
        <div id="lista-isc">${!tappeVisibili.length ? vuoto('Nessuna tappa con iscrizioni aperte', 'Quando si aprono le iscrizioni di una tappa, la trovi qui.') : !giocatori.length ? vuoto(gen ? 'Prima inserisci i dati del giocatore' : 'Prima inserisci un giocatore', 'Poi potrai iscriverlo alle tappe aperte.') : tappeVisibili.map(t => cardIscrizioni(t, giocatori, iscrizioni, categorie, iscrive, certs)).join('')}</div>
      </section>
    </div>`;

  const ricarica = () => area(app, null, annullato);

  // ---- giocatori
  $$('#nuovo-g, [data-nuovo]').forEach(b => b.addEventListener('click', () => formGiocatore(null, societa, ricarica)));
  $$('[data-modifica]').forEach(b => b.addEventListener('click', () => formGiocatore(giocatori.find(g => g.id === Number(b.dataset.modifica)), societa, ricarica)));
  $$('[data-cert]').forEach(b => b.addEventListener('click', () => modaleCertificati(giocatori.find(g => g.id === Number(b.dataset.cert)), { puoModificare: true, fatto: ricarica })));
  $$('[data-elimina]').forEach(b => b.addEventListener('click', async () => {
    const g = giocatori.find(x => x.id === Number(b.dataset.elimina));
    if (!await conferma('Eliminare il giocatore?', `${esc(g.nome)} ${esc(g.cognome)} verrà rimosso insieme alle sue iscrizioni e ai suoi risultati.`, `Elimina ${g.nome}`, true)) return;
    try { await q(sb.from('giocatori').delete().eq('id', g.id)); toast('Giocatore eliminato.'); ricarica(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
  $('#cerca-g')?.addEventListener('input', e => {
    const s = e.target.value.toLowerCase().trim();
    $$('#lista-g tbody tr, #lista-isc tbody tr').forEach(tr => { tr.hidden = s && !tr.dataset.nome.includes(s); });
  });
  $('#set-soc')?.addEventListener('click', () => scegliSocieta(societa, ricarica));

  // ---- iscrizioni
  $$('[data-iscrivi]').forEach(b => b.addEventListener('click', async () => {
    const [tappaId, gId] = b.dataset.iscrivi.split(':').map(Number);
    const cat = Number($(`#cat-${tappaId}-${gId}`).value);
    if (!cat) { toast('Scegli la categoria.', 'error'); return; }
    b.disabled = true;
    try {
      await q(sb.from('iscrizioni').insert({ tappa_id: tappaId, giocatore_id: gId, categoria_id: cat }));
      toast('Iscrizione registrata.');
      ricarica();
    } catch (e) { b.disabled = false; toast(messaggioErrore(e), 'error'); }
  }));
  $$('[data-ritira]').forEach(b => b.addEventListener('click', async () => {
    const isc = iscrizioni.find(i => i.id === Number(b.dataset.ritira));
    const g = giocatori.find(x => x.id === isc.giocatore_id);
    if (!await conferma('Ritirare il giocatore?', `${esc(g.nome)} non sarà più iscritto a questa tappa.`, 'Ritira', true)) return;
    try { await q(sb.from('iscrizioni').delete().eq('id', isc.id)); toast('Iscrizione ritirata.'); ricarica(); } catch (e) { toast(messaggioErrore(e), 'error'); }
  }));
}

function tabellaGiocatori(giocatori, nomeSoc, categorie, certs) {
  return `<div class="table-scroll"><table class="table">
    <thead><tr><th>Giocatore</th><th class="num">Anno</th><th>Società</th><th>Categoria</th><th>FITeT</th><th>Certificato medico</th><th class="actions"><span class="sr-only">Azioni</span></th></tr></thead>
    <tbody>${giocatori.map(g => `
      <tr data-nome="${esc((g.nome + ' ' + g.cognome).toLowerCase())}">
        <td><strong>${esc(g.nome)} ${esc(g.cognome)}</strong>${g.sesso ? ` <small class="muted">${g.sesso}</small>` : ''}</td>
        <td class="num">${g.anno_nascita || '–'}</td>
        <td>${esc(nomeSoc(g.societa_id))}</td>
        <td>${esc(categoriaSuggerita(categorie, g.anno_nascita)?.nome || '–')}</td>
        <td>${badgeFitet(g)}${g.tessera_fitet ? `<small class="block muted selectable">Tessera ${esc(g.tessera_fitet)}</small>` : ''}</td>
        <td>${badgeCert(ultimoCert(certs, g.id))} <button class="link-btn" data-cert="${g.id}">${ultimoCert(certs, g.id) ? 'Gestisci' : 'Carica'}</button></td>
        <td class="actions">
          <button class="btn btn-ghost btn-sm" data-modifica="${g.id}">Modifica</button>
          <button class="icon-btn danger" data-elimina="${g.id}" aria-label="Elimina ${esc(g.nome)}" title="Elimina">✕</button>
        </td>
      </tr>`).join('')}</tbody></table></div>`;
}

export function badgeFitet(g) {
  if (!g.stato_fitet) return '<span class="chip chip-warn">Da indicare</span>';
  if (g.stato_fitet === 'classificato') return '<span class="chip chip-err">Classificato: non ammesso</span>';
  const testo = { non_tesserato: 'Non tesserato', non_classificato: 'Non classificato', fuori_quadro: 'Fuori quadro' }[g.stato_fitet];
  return `<span class="chip ${g.classifica_verificata ? 'chip-ok' : 'chip-muted'}" title="${g.classifica_verificata ? 'Verificato dagli organizzatori' : 'Dichiarato, da verificare'}">${testo}${g.classifica_verificata ? ' ✓' : ''}</span>`;
}

function cardIscrizioni(t, giocatori, iscrizioni, categorie, iscrive, certs) {
  const d = dataParti(t.data);
  const cats = (t.tappe_categorie || []).map(tc => categorie.find(c => c.id === tc.categoria_id)).filter(Boolean).sort((a, b) => a.ordine - b.ordine);
  const nIscritti = iscrizioni.filter(i => i.tappa_id === t.id).length;
  const aperta = iscrizioniAperte(t);
  return `
    <article class="card isc-card">
      <header class="isc-head">
        <div class="tappa-data small" aria-hidden="true"><span class="g">${d.giorno}</span><span class="m">${d.mese}</span></div>
        <div>
          <h3><a href="#tappa-${t.id}">${esc(t.titolo)}</a></h3>
          <p class="meta">${esc(dataLunga(t.data))} · ${esc(t.luogo || '')}${t.scadenza_iscrizioni ? ` · iscrizioni entro il ${esc(dataLunga(t.scadenza_iscrizioni))}` : ''}</p>
          ${!aperta ? '<p class="meta"><span class="chip chip-warn">Iscrizioni chiuse: puoi ancora modificare come organizzatore</span></p>' : ''}
        </div>
        <span class="count" title="Tuoi giocatori iscritti">${nIscritti} iscritti</span>
      </header>
      ${!cats.length ? '<p class="muted">Categorie non ancora definite per questa tappa.</p>' : `
      <div class="table-scroll"><table class="table compact">
        <tbody>${giocatori.map(g => {
          const mie = iscrizioni.filter(i => i.tappa_id === t.id && i.giocatore_id === g.id);
          const ammesse = cats.filter(c => categoriaAmmessa(c, g.anno_nascita));
          const sugg = categoriaSuggerita(ammesse, g.anno_nascita) || ammesse[0];
          const cert = ultimoCert(certs, g.id);
          return `<tr data-nome="${esc((g.nome + ' ' + g.cognome).toLowerCase())}">
            <td><strong>${esc(g.nome)} ${esc(g.cognome)}</strong></td>
            <td class="isc-cell">${mie.length ? mie.map(i => `<span class="chip chip-ok">Iscritto · ${esc(categorie.find(c => c.id === i.categoria_id)?.nome || '')}</span> ${iscrive || isAdmin() ? `<button class="link-btn danger" data-ritira="${i.id}">Ritira</button>` : ''}`).join(' ')
              : !iscrive ? '<span class="muted">Non iscritto</span>'
              : !g.stato_fitet ? '<span class="muted">Manca la situazione FITeT</span>'
              : g.stato_fitet === 'classificato' ? '<span class="muted">Non ammesso: ha una classifica FITeT</span>'
              : !ammesse.length ? '<span class="muted">Nessuna categoria di questa tappa è adatta all\'età</span>' : `
              <label class="sr-only" for="cat-${t.id}-${g.id}">Categoria per ${esc(g.nome)}</label>
              <select id="cat-${t.id}-${g.id}" class="select-sm">
                ${ammesse.map(c => `<option value="${c.id}" ${sugg?.id === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}
              </select>
              <button class="btn btn-primary btn-sm" data-iscrivi="${t.id}:${g.id}">Iscrivi</button>`}
              ${statoCert(cert, t.data) !== 'ok' ? `<span class="chip chip-err" title="Il certificato medico manca o scade prima della tappa">⚑ ${cert ? 'Certificato scaduto' : 'Senza certificato'}</span>` : ''}
            </td></tr>`;
        }).join('')}</tbody></table></div>`}
    </article>`;
}

function formGiocatore(g, societa, fatto) {
  const p = sessione.profilo || {};
  const bloccata = isResponsabile() && !isAdmin();
  const socDefault = g?.societa_id || p.societa_id || '';
  const annoMax = new Date().getFullYear() - 4;
  modale(g ? 'Modifica giocatore' : 'Nuovo giocatore', `
    <form id="f-g" novalidate>
      <div class="grid-2">
        <div class="field"><label for="g-nome">Nome</label><input id="g-nome" value="${esc(g?.nome || '')}" required></div>
        <div class="field"><label for="g-cognome">Cognome</label><input id="g-cognome" value="${esc(g?.cognome || '')}" required></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="g-anno">Anno di nascita</label><input id="g-anno" type="number" inputmode="numeric" min="2000" max="${annoMax}" value="${g?.anno_nascita || ''}" placeholder="es. 2015"></div>
        <div class="field"><label for="g-sesso">Sesso</label>
          <select id="g-sesso"><option value="">—</option><option value="M" ${g?.sesso === 'M' ? 'selected' : ''}>Maschile</option><option value="F" ${g?.sesso === 'F' ? 'selected' : ''}>Femminile</option></select>
        </div>
      </div>
      <div class="field"><label for="g-soc">Società di appartenenza</label>
        <select id="g-soc" ${bloccata ? 'disabled' : ''}>
          <option value="">Scegli…</option>
          ${societa.map(s => `<option value="${s.id}" ${Number(socDefault) === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}
        </select>
        ${bloccata ? '<small class="hint">Puoi inserire solo giocatori della tua società.</small>' : ''}
      </div>
      <div class="grid-2">
        <div class="field"><label for="g-fitet">Situazione FITeT</label>
          <select id="g-fitet" required>
            <option value="">Scegli…</option>
            ${Object.entries(STATI_FITET).filter(([k]) => k !== 'non_classificato' || g?.stato_fitet === k).map(([k, v]) => `<option value="${k}" ${g?.stato_fitet === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>
        <div class="field" id="g-tessera-wrap"><label for="g-tessera">N. tessera FITeT <span class="opt">se tesserato</span></label><input id="g-tessera" inputmode="numeric" value="${esc(g?.tessera_fitet || '')}"></div>
      </div>
      <p class="hint" id="g-fitet-hint">Possono giocare i non tesserati FITeT e i tesserati fuori quadro. Gli organizzatori controllano la classifica prima della tappa.</p>
      <div class="field"><label for="g-note">Note <span class="opt">facoltativo</span></label><input id="g-note" value="${esc(g?.note || '')}"></div>
      <p class="form-error" id="g-err" role="alert" hidden></p>
      <div class="row-end">
        <button type="button" class="btn btn-ghost" data-chiudi>Annulla</button>
        <button type="submit" class="btn btn-primary">${g ? 'Salva modifiche' : 'Aggiungi giocatore'}</button>
      </div>
    </form>`, (el, chiudi) => {
    const selF = el.querySelector('#g-fitet'), hint = el.querySelector('#g-fitet-hint');
    const aggF = () => {
      el.querySelector('#g-tessera-wrap').hidden = !selF.value || selF.value === 'non_tesserato';
      const no = selF.value === 'classificato';
      hint.textContent = no ? 'Chi ha una classifica FITeT non può partecipare al circuito. Puoi salvarlo, ma non iscriverlo alle tappe.' : 'Possono giocare i non tesserati FITeT e i tesserati fuori quadro. Gli organizzatori controllano la classifica prima della tappa.';
      hint.classList.toggle('danger', no);
    };
    selF.addEventListener('change', aggF);
    aggF();
    el.querySelector('#f-g').addEventListener('submit', async e => {
      e.preventDefault();
      const err = el.querySelector('#g-err');
      const dati = {
        nome: el.querySelector('#g-nome').value.trim(),
        cognome: el.querySelector('#g-cognome').value.trim(),
        anno_nascita: Number(el.querySelector('#g-anno').value) || null,
        sesso: el.querySelector('#g-sesso').value || null,
        societa_id: Number(el.querySelector('#g-soc').value) || null,
        note: el.querySelector('#g-note').value.trim() || null,
        stato_fitet: selF.value || null,
        tessera_fitet: selF.value && selF.value !== 'non_tesserato' ? (el.querySelector('#g-tessera').value.trim() || null) : null,
      };
      const manca = [];
      if (!dati.stato_fitet) manca.push('situazione FITeT');
      if (!dati.nome) manca.push('nome');
      if (!dati.cognome) manca.push('cognome');
      if (!dati.societa_id) manca.push('società');
      if (manca.length) { err.textContent = `Manca: ${manca.join(', ')}.`; err.hidden = false; return; }
      if (dati.anno_nascita && (dati.anno_nascita < 2000 || dati.anno_nascita > annoMax)) { err.textContent = `L'anno di nascita deve essere tra il 2000 e il ${annoMax}.`; err.hidden = false; return; }
      try {
        if (g) await q(sb.from('giocatori').update(dati).eq('id', g.id));
        else await q(sb.from('giocatori').insert(dati));
        chiudi();
        toast(g ? 'Modifiche salvate.' : 'Giocatore aggiunto.');
        fatto();
      } catch (ex) { err.textContent = messaggioErrore(ex); err.hidden = false; }
    });
  });
}

function scegliSocieta(societa, fatto) {
  modale('La tua società', `
    <form id="f-s">
      <div class="field"><label for="s-soc">Società</label>
        <select id="s-soc"><option value="">Scegli…</option>${societa.map(s => `<option value="${s.id}">${esc(s.nome)}</option>`).join('')}</select></div>
      <div class="row-end"><button type="button" class="btn btn-ghost" data-chiudi>Annulla</button><button class="btn btn-primary">Salva</button></div>
    </form>`, (el, chiudi) => {
    el.querySelector('#f-s').addEventListener('submit', async e => {
      e.preventDefault();
      const id = Number(el.querySelector('#s-soc').value);
      if (!id) return;
      try {
        await q(sb.from('profili').update({ societa_id: id }).eq('id', sessione.user.id));
        sessione.profilo.societa_id = id;
        chiudi(); fatto();
      } catch (ex) { toast(messaggioErrore(ex), 'error'); }
    });
  });
}
