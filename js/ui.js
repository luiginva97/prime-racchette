// Piccoli aiuti per l'interfaccia.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const MESI_LUNGHI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

export function dataParti(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return { giorno: d, mese: MESI[m - 1], meseLungo: MESI_LUNGHI[m - 1], anno: y, settimana: GIORNI[dt.getDay()] };
}

export function dataLunga(iso) {
  const p = dataParti(iso);
  return p ? `${p.settimana} ${p.giorno} ${p.meseLungo} ${p.anno}` : '';
}

export function dataBreve(iso) {
  const p = dataParti(iso);
  return p ? `${p.giorno} ${p.mese} ${p.anno}` : '';
}

export function oggiISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const STATI_TAPPA = {
  bozza: { testo: 'Bozza', classe: 'muted' },
  aperta: { testo: 'Iscrizioni aperte', classe: 'ok' },
  chiusa: { testo: 'Iscrizioni chiuse', classe: 'warn' },
  in_corso: { testo: 'In corso', classe: 'live' },
  conclusa: { testo: 'Conclusa', classe: 'muted' },
};

export function iscrizioniAperte(t) {
  return t.stato === 'aperta' && (!t.scadenza_iscrizioni || oggiISO() <= t.scadenza_iscrizioni);
}

/** "Iscrizioni aperte fino a giovedì 10 dicembre (ancora 3 giorni)" */
export function testoChiusura(t) {
  if (!iscrizioniAperte(t)) return t.stato === 'aperta' || t.stato === 'chiusa' ? 'Iscrizioni chiuse.' : '';
  if (!t.scadenza_iscrizioni) return 'Iscrizioni aperte.';
  const [y, m, d] = t.scadenza_iscrizioni.split('-').map(Number);
  const oggi = new Date(); oggi.setHours(0, 0, 0, 0);
  const giorni = Math.round((new Date(y, m - 1, d) - oggi) / 86400000);
  const quando = giorni === 0 ? 'chiudono oggi' : giorni === 1 ? 'chiudono domani' : `ancora ${giorni} giorni`;
  return `Iscrizioni aperte fino a ${dataLunga(t.scadenza_iscrizioni)} (${quando}).`;
}

export function statoChip(t) {
  let s = STATI_TAPPA[t.stato] || STATI_TAPPA.bozza;
  if (t.stato === 'aperta' && !iscrizioniAperte(t)) s = STATI_TAPPA.chiusa;
  return `<span class="chip chip-${s.classe}">${s.testo}</span>`;
}

/** Società che organizzano il circuito, nell'ordine stabilito. */
export function organizzatrici(societa) {
  return societa.filter(s => s.organizzatrice).sort((a, b) => (a.ordine || 0) - (b.ordine || 0));
}

/** Fila di loghi delle società organizzatrici. */
export function stripLoghi(societa, cls = '') {
  const o = organizzatrici(societa).filter(s => s.logo_url);
  return o.length ? `<div class="loghi ${cls}">${o.map(s => `<span class="logo-chip" title="${esc(s.nome)}"><img src="${esc(s.logo_url)}" alt="${esc(s.nome)}" loading="lazy"></span>`).join('')}</div>` : '';
}

let toastTimer;
export function toast(msg, tipo = 'ok') {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = `toast toast-${tipo} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

/** Finestra modale. contenuto: HTML; onMount(el, chiudi) per collegare gli eventi. */
export function modale(titolo, contenuto, onMount, onChiudi) {
  const prima = document.activeElement;
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-titolo">
      <div class="modal-head">
        <h3 id="modal-titolo">${esc(titolo)}</h3>
        <button class="icon-btn" data-chiudi aria-label="Chiudi">✕</button>
      </div>
      <div class="modal-body">${contenuto}</div>
    </div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const chiudi = () => {
    wrap.remove();
    document.body.classList.remove('no-scroll');
    document.removeEventListener('keydown', onKey);
    prima?.focus?.();
    onChiudi?.();
  };
  const onKey = e => { if (e.key === 'Escape') chiudi(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-chiudi]')) chiudi(); });
  onMount?.(wrap, chiudi);
  setTimeout(() => (wrap.querySelector('input, select, textarea, button:not([data-chiudi])') || wrap.querySelector('button'))?.focus(), 30);
  return chiudi;
}

/** Conferma in pagina (il browser in alcuni contesti blocca confirm()). */
export function conferma(titolo, testo, etichetta = 'Conferma', pericolo = false) {
  return new Promise(resolve => {
    let risposta = false;
    modale(titolo, `
      <p>${testo}</p>
      <div class="row-end">
        <button class="btn btn-ghost" data-chiudi>Annulla</button>
        <button class="btn ${pericolo ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(etichetta)}</button>
      </div>`, (el, c) => {
      el.querySelector('[data-ok]').addEventListener('click', () => { risposta = true; c(); });
    }, () => resolve(risposta));
  });
}

export function scaricaCSV(nome, righe) {
  const csv = righe.map(r => r.map(v => {
    const s = String(v ?? '');
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(';')).join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export function caricamento(testo = 'Caricamento…') {
  return `<div class="loading"><span class="spinner" aria-hidden="true"></span>${esc(testo)}</div>`;
}

export function vuoto(titolo, testo = '', azione = '') {
  return `<div class="empty"><strong>${esc(titolo)}</strong>${testo ? `<p>${testo}</p>` : ''}${azione}</div>`;
}

export function messaggioErrore(err) {
  const m = err?.message || String(err);
  if (/Invalid login credentials/i.test(m)) return 'Email o password non corrette.';
  if (/Email not confirmed/i.test(m)) return 'Devi prima confermare l\'email: controlla la posta (anche lo spam).';
  if (/User already registered/i.test(m)) return 'Esiste già un account con questa email. Prova ad accedere.';
  if (/Password should be/i.test(m)) return 'La password deve avere almeno 6 caratteri.';
  if (/duplicate key|unique/i.test(m)) return 'Questo dato è già presente.';
  if (/row-level security/i.test(m)) return 'Non hai i permessi per questa operazione.';
  if (/rate limit/i.test(m)) return 'Troppe richieste in poco tempo. Riprova tra qualche minuto.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Connessione non riuscita. Controlla la rete e riprova.';
  return m;
}
