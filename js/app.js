import { sb, sessione, caricaSessione, isAdmin, puoOrganizzare, elencoSocieta } from './db.js';
import { $, $$, esc, messaggioErrore, stripLoghi } from './ui.js';
import { EMAIL_CONTATTO } from './config.js';
import * as pubblico from './views/pubblico.js';
import * as accesso from './views/accesso.js';
import * as area from './views/area.js';
import * as admin from './views/admin.js';
import { locandina } from './views/locandina.js';

// Rotte: #nome oppure #nome-ID (es. #tappa-12)
const rotte = {
  home: pubblico.home,
  tappe: pubblico.tappe,
  tappa: pubblico.tappa,
  classifica: pubblico.classifica,
  regolamento: pubblico.regolamento,
  privacy: pubblico.privacy,
  accedi: accesso.accedi,
  registrati: accesso.registrati,
  'nuova-password': accesso.nuovaPassword,
  area: area.area,
  admin: admin.admin,
  locandina,
};

function leggiRotta() {
  const h = decodeURIComponent(location.hash.replace(/^#/, '')) || 'home';
  const m = h.match(/^([a-z-]+?)(?:-(\d+))?$/);
  if (!m) return { nome: 'home', id: null };
  return { nome: rotte[m[1]] ? m[1] : (rotte[h] ? h : 'home'), id: m[2] ? Number(m[2]) : null };
}

function aggiornaNav(nome) {
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === nome || (nome === 'tappa' && a.dataset.nav === 'tappe')));
  const u = $('#nav-utente');
  if (sessione.user) {
    u.innerHTML = `
      ${puoOrganizzare() ? '<a href="#admin" data-nav="admin" class="nav-org">⚙ Organizzazione</a>' : ''}
      <a href="#area" data-nav="area" class="nav-cta">Giocatori e iscrizioni</a>
      <button class="link-btn" id="esci">Esci</button>`;
    $('#esci').addEventListener('click', async () => {
      await sb.auth.signOut();
      location.hash = '#home';
    });
  } else {
    u.innerHTML = `<a href="#accedi" data-nav="accedi">Accedi</a><a href="#registrati" class="nav-cta" data-nav="registrati">Crea account</a>`;
  }
  $$('[data-nav]', u).forEach(a => a.classList.toggle('active', a.dataset.nav === nome));
}

let rendering = 0;
async function render() {
  const turno = ++rendering;
  const { nome, id } = leggiRotta();
  aggiornaNav(nome);
  chiudiMenu();
  const app = $('#app');
  app.innerHTML = '';
  window.scrollTo(0, 0);
  try {
    await rotte[nome](app, id, () => turno !== rendering);
  } catch (e) {
    console.error(e);
    if (turno === rendering) app.innerHTML = `<div class="wrap section"><div class="alert alert-error">Qualcosa non ha funzionato: ${esc(messaggioErrore(e))}. <a href="#home">Torna alla home</a></div></div>`;
  }
}

function chiudiMenu() {
  $('#nav').classList.remove('open');
  $('#menu-btn').setAttribute('aria-expanded', 'false');
}

$('#menu-btn').addEventListener('click', () => {
  const open = $('#nav').classList.toggle('open');
  $('#menu-btn').setAttribute('aria-expanded', String(open));
});

$('#footer-contatto').innerHTML = `Contatti: <span class="selectable">${esc(EMAIL_CONTATTO)}</span>`;

window.addEventListener('hashchange', render);
elencoSocieta().then(s => { const el = $('#footer-loghi'); if (el) el.innerHTML = stripLoghi(s, 'small'); }).catch(() => {});

let ultimoUtente;
// Importante: dentro questa funzione non si aspettano chiamate a Supabase (getSession, query…):
// con una sessione scaduta il rinnovo del token tiene il "lock" e l'attesa si blocca per sempre.
// Per questo il lavoro viene rimandato con setTimeout, fuori dalla callback.
sb.auth.onAuthStateChange((evento, s) => {
  if (evento === 'PASSWORD_RECOVERY') { location.hash = '#nuova-password'; }
  const id = s?.user?.id || null;
  if (id === ultimoUtente && evento !== 'USER_UPDATED') return;
  ultimoUtente = id;
  setTimeout(async () => {
    try { await caricaSessione(); } catch (e) { console.error(e); }
    render();
  }, 0);
});

// Rete di sicurezza: se la pagina resta in caricamento troppo a lungo (sessione vecchia o corrotta),
// propone di ripartire da zero invece di girare all'infinito.
setTimeout(() => {
  const app = document.querySelector('#app');
  if (app && app.querySelector('.loading, .spinner, [data-caricamento]') && !app.querySelector('.alert')) {
    app.insertAdjacentHTML('beforeend', `<div class="wrap section"><div class="alert alert-warn">Il caricamento sta durando più del solito. <button class="link-btn" id="reset-sess">Riparti da zero</button> (ti chiederà di accedere di nuovo).</div></div>`);
    document.querySelector('#reset-sess')?.addEventListener('click', async () => {
      try { await sb.auth.signOut({ scope: 'local' }); } catch {}
      try { Object.keys(localStorage).filter(k => k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); } catch {}
      location.href = location.pathname + '#home'; location.reload();
    });
  }
}, 10000);

window.addEventListener('pr:sessione', async () => { await caricaSessione(); render(); });
