// Accesso e registrazione: stessa impostazione del gestionale (pannello a due colonne).
import { sb, sessione, elencoSocieta, impostazioni } from '../db.js';
import { esc, $, toast, messaggioErrore, stripLoghi } from '../ui.js';
import { STAGIONE } from '../config.js';

const urlRitorno = () => location.origin + location.pathname;

const OCCHIO = '<svg class="eye-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const OCCHIO_NO = '<svg class="eye-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.1 3.9M6.2 6.2C3.5 8.1 2 12 2 12s3.6 7 10 7c1.1 0 2.1-.2 3-.5"/></svg>';

const REGOLE = [
  ['length', 'Almeno 8 caratteri', p => p.length >= 8],
  ['upper', 'Una lettera maiuscola', p => /[A-ZÀ-Ý]/.test(p)],
  ['lower', 'Una lettera minuscola', p => /[a-zà-ÿ]/.test(p)],
  ['number', 'Un numero', p => /\d/.test(p)],
  ['symbol', 'Un simbolo (es. !, ?, #)', p => /[^A-Za-zÀ-ÿ0-9]/.test(p)],
];
const passwordValida = p => REGOLE.every(([, , f]) => f(p));

function inviando(btn, si, testo) {
  btn.disabled = si;
  if (si) { btn.dataset.testo = btn.innerHTML; btn.textContent = testo; } else if (btn.dataset.testo) btn.innerHTML = btn.dataset.testo;
}

function campoPassword(id, etichetta, autocomplete, extra = '') {
  return `<div class="field"><label for="${id}">${etichetta}</label>
    <div class="password-field"><input id="${id}" type="password" autocomplete="${autocomplete}" ${extra}>
    <button class="password-toggle" type="button" data-toggle="${id}" aria-label="Mostra password" title="Mostra password">${OCCHIO}</button></div>`;
}

function collegaOcchi(root) {
  root.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => {
    const input = root.querySelector('#' + b.dataset.toggle);
    const mostra = input.type === 'password';
    input.type = mostra ? 'text' : 'password';
    const label = mostra ? 'Nascondi password' : 'Mostra password';
    b.setAttribute('aria-label', label); b.title = label;
    b.innerHTML = mostra ? OCCHIO_NO : OCCHIO;
    input.focus();
  }));
}

let loghiCache = '';
function lato(titolo, testo, punti = []) {
  return `
    <aside class="login-brand">
      <div class="brand-mark"><img src="assets/logo.svg" alt="Logo Circuito Prime Racchette"></div>
      <span class="eyebrow">Circuito giovanile di tennistavolo</span>
      <h1>${titolo}</h1>
      <p>${testo}</p>
      ${punti.length ? `<ul>${punti.map(p => `<li>${p}</li>`).join('')}</ul>` : ''}
      <p style="margin-top:28px"><span class="hero-season">Stagione ${esc(STAGIONE)}</span></p>
      ${loghiCache ? `<div class="login-org"><span>Organizzato da</span>${loghiCache}</div>` : ''}
    </aside>`;
}

async function caricaLoghi() {
  if (!loghiCache) { try { loghiCache = stripLoghi(await elencoSocieta(), 'small'); } catch { loghiCache = ''; } }
}

export async function accedi(app) {
  if (sessione.user) { location.hash = '#area'; return; }
  await caricaLoghi();
  app.innerHTML = `
    <div class="wrap">
      <section class="login-shell">
        ${lato('Prime<br>Racchette', 'Lo spazio delle società del circuito: iscrizioni alle tappe, giocatori, gironi e risultati in un unico posto.')}
        <section class="login-panel">
          <div class="login-heading"><span class="eyebrow-dark">Area società</span><h2>Bentornato!</h2><p>Accedi per gestire giocatori e iscrizioni.</p></div>
          <form id="f-login" novalidate>
            <div class="field"><label for="l-email">Email</label><input id="l-email" type="email" autocomplete="username" placeholder="nome@esempio.it" required></div>
            ${campoPassword('l-pass', 'Password', 'current-password', 'placeholder="Inserisci la password" required')}</div>
            <p class="form-error" id="l-err" role="alert" hidden></p>
            <button class="btn login-submit" type="submit">Accedi <span aria-hidden="true">→</span></button>
          </form>
          <div class="login-divider">Prima volta?</div>
          <a class="btn btn-soft register-btn" href="#registrati">Registra la tua società</a>
          <button class="forgot-link" type="button" id="l-reset">Password dimenticata?</button>
          <p class="login-note">Gli account dei responsabili di società vengono abilitati dagli organizzatori del circuito.</p>
        </section>
      </section>
    </div>`;
  collegaOcchi(app);
  const err = $('#l-err');
  const mostraErr = m => { err.textContent = m; err.hidden = false; };
  $('#f-login').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('#f-login button[type=submit]');
    err.hidden = true;
    const email = $('#l-email').value.trim(), password = $('#l-pass').value;
    if (!email || !password) return mostraErr('Inserisci email e password.');
    inviando(btn, true, 'Accesso in corso…');
    const { error } = await sb.auth.signInWithPassword({ email, password });
    inviando(btn, false);
    if (error) return mostraErr(messaggioErrore(error));
    location.hash = '#area';
  });
  $('#l-reset').addEventListener('click', async () => {
    const email = $('#l-email').value.trim();
    if (!email) { mostraErr('Scrivi la tua email nel campo qui sopra, poi premi di nuovo "Password dimenticata?".'); $('#l-email').focus(); return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: urlRitorno() });
    if (error) return mostraErr(messaggioErrore(error));
    toast('Ti abbiamo inviato un\'email per reimpostare la password.');
  });
}

function aiutoPassword() {
  return `<div id="password-help" class="password-help"><div class="password-count" id="password-count">0 caratteri</div>
    <ul class="password-rules">${REGOLE.map(([k, t]) => `<li id="rule-${k}">${t}</li>`).join('')}</ul></div>`;
}

function collegaRegole(root, idPass, idRipeti) {
  const p = root.querySelector('#' + idPass), r = idRipeti ? root.querySelector('#' + idRipeti) : null;
  const match = root.querySelector('#password-match');
  const agg = () => {
    const v = p.value;
    root.querySelector('#password-count').textContent = `${v.length} ${v.length === 1 ? 'carattere' : 'caratteri'}`;
    REGOLE.forEach(([k, , f]) => root.querySelector('#rule-' + k).classList.toggle('valid', f(v)));
    if (r && match) {
      if (!r.value) { match.textContent = 'Ripeti la password per verificarla.'; match.className = 'password-match'; }
      else if (r.value === v) { match.textContent = 'Le password coincidono.'; match.className = 'password-match valid'; }
      else { match.textContent = 'Le password non coincidono.'; match.className = 'password-match invalid'; }
    }
  };
  p.addEventListener('input', agg);
  r?.addEventListener('input', agg);
  agg();
}

export async function registrati(app) {
  if (sessione.user) { location.hash = '#area'; return; }
  const [societa, imp] = await Promise.all([elencoSocieta(), impostazioni(), caricaLoghi()]);
  const solo = imp.solo_societa;
  const R = '<span class="req" aria-hidden="true">*</span>';
  app.innerHTML = `
    <div class="wrap">
      <section class="login-shell wide">
        ${lato('Registra la tua società', solo
          ? 'Le iscrizioni alle tappe le fanno i responsabili delle società. Crea il tuo account: dopo l\'abilitazione potrai iscrivere i tuoi ragazzi.'
          : 'Crea il tuo account per inserire i giocatori e iscriverli alle tappe.',
          ['Inserisci i ragazzi una volta sola', 'Iscrivili alle tappe entro la chiusura', 'Segui gironi, tabelloni e classifica'])}
        <section class="login-panel">
          <div class="login-heading"><span class="eyebrow-dark">Nuovo account</span><h2>Richiedi accesso</h2><p>Gli organizzatori approveranno l'account da responsabile.</p></div>
          <p class="required-note">${R} Campi obbligatori.</p>
          <form id="f-reg" novalidate>
            <fieldset class="field">
              <legend>Ti registri come ${R}</legend>
              <div class="choice-row">
                <label class="choice"><input type="radio" name="ruolo" value="responsabile" ${solo ? 'checked' : ''}><span><strong>Responsabile di società</strong><small>Iscrivo i ragazzi della mia società</small></span></label>
                <label class="choice"><input type="radio" name="ruolo" value="genitore" ${solo ? '' : 'checked'}><span><strong>Genitore</strong><small>${solo ? 'Inserisco i dati di mio figlio: lo iscrive la società' : 'Iscrivo mio figlio o mia figlia'}</small></span></label>
              </div>
            </fieldset>
            <div class="grid-2">
              <div class="field"><label for="r-nome">Nome ${R}</label><input id="r-nome" autocomplete="given-name" maxlength="80" required></div>
              <div class="field"><label for="r-cognome">Cognome ${R}</label><input id="r-cognome" autocomplete="family-name" maxlength="80" required></div>
            </div>
            <div class="grid-2">
              <div class="field"><label for="r-email">Email ${R}</label><input id="r-email" type="email" autocomplete="email" maxlength="254" required></div>
              <div class="field"><label for="r-tel">Telefono <span class="opt">facoltativo</span></label><input id="r-tel" type="tel" autocomplete="tel"></div>
            </div>
            <div class="field">
              <label for="r-soc">Società ${R}</label>
              <select id="r-soc" required>
                <option value="">Scegli la società…</option>
                ${societa.map(s => `<option value="${s.id}">${esc(s.nome)}</option>`).join('')}
                <option value="nuova">La mia società non è in elenco</option>
              </select>
            </div>
            <div class="grid-2" id="r-nuova" hidden>
              <div class="field"><label for="r-soc-nome">Nome della società ${R}</label><input id="r-soc-nome"></div>
              <div class="field"><label for="r-soc-citta">Città</label><input id="r-soc-citta"></div>
            </div>
            ${campoPassword('r-pass', `Password ${R}`, 'new-password', 'aria-describedby="password-help" required')}${aiutoPassword()}</div>
            ${campoPassword('r-pass2', `Ripeti password ${R}`, 'new-password', 'aria-describedby="password-match" required')}<div id="password-match" class="password-match" aria-live="polite">Ripeti la password per verificarla.</div></div>
            <label class="check"><input type="checkbox" id="r-privacy"> <span>Ho letto l'<a href="#privacy" target="_blank">informativa privacy</a> e dichiaro di essere responsabile autorizzato della società o genitore/tutore del giocatore.</span></label>
            <p class="form-error" id="r-err" role="alert" hidden></p>
            <button class="btn login-submit" type="submit">Invia richiesta <span aria-hidden="true">→</span></button>
          </form>
          <a class="forgot-link" href="#accedi">Hai già un account? Accedi</a>
        </section>
      </section>
    </div>`;

  collegaOcchi(app);
  collegaRegole(app, 'r-pass', 'r-pass2');
  $('#r-soc').addEventListener('change', e => { $('#r-nuova').hidden = e.target.value !== 'nuova'; });
  const ruolo = () => document.querySelector('input[name=ruolo]:checked').value;

  const err = $('#r-err');
  const mostraErr = m => { err.textContent = m; err.hidden = false; };
  $('#f-reg').addEventListener('submit', async e => {
    e.preventDefault();
    err.hidden = true;
    const v = id => $(id).value.trim();
    const soc = $('#r-soc').value;
    const mancanti = [];
    if (!v('#r-nome')) mancanti.push('nome');
    if (!v('#r-cognome')) mancanti.push('cognome');
    if (!/^\S+@\S+\.\S+$/.test(v('#r-email'))) mancanti.push('un\'email valida');
    if (!soc) mancanti.push('la società');
    if (soc === 'nuova' && !v('#r-soc-nome')) mancanti.push('il nome della società');
    if (mancanti.length) return mostraErr(`Manca: ${mancanti.join(', ')}.`);
    if (!passwordValida($('#r-pass').value)) return mostraErr('La password non rispetta ancora tutti i requisiti indicati.');
    if ($('#r-pass').value !== $('#r-pass2').value) return mostraErr('Le due password non coincidono.');
    if (!$('#r-privacy').checked) return mostraErr('Per continuare spunta la dichiarazione sulla privacy.');

    const btn = $('#f-reg button[type=submit]');
    inviando(btn, true, 'Invio in corso…');
    const { data, error } = await sb.auth.signUp({
      email: v('#r-email'),
      password: $('#r-pass').value,
      options: {
        emailRedirectTo: urlRitorno(),
        data: {
          nome: v('#r-nome'), cognome: v('#r-cognome'), telefono: v('#r-tel') || null,
          ruolo: ruolo(),
          societa_id: soc !== 'nuova' ? soc : '',
          societa_nuova: soc === 'nuova' ? v('#r-soc-nome') : null,
          societa_citta: soc === 'nuova' ? v('#r-soc-citta') : null,
        },
      },
    });
    inviando(btn, false);
    if (error) return mostraErr(messaggioErrore(error));
    if (data.session) { location.hash = '#area'; return; }
    app.innerHTML = `
      <div class="wrap"><div class="card login-done">
        <span class="eyebrow-dark">Richiesta inviata</span>
        <h2>Controlla la tua email</h2>
        <p>Abbiamo inviato un link di conferma a <strong>${esc(data.user?.email || '')}</strong>. Aprilo per attivare l'account.</p>
        <p class="muted">${ruolo() === 'responsabile' ? 'Dopo la conferma potrai inserire i giocatori; potrai iscriverli alle tappe appena gli organizzatori avranno abilitato il tuo account.' : 'Dopo la conferma potrai inserire i dati di tuo figlio.'} Non trovi l'email? Guarda anche nello spam.</p>
        <a class="btn" href="#accedi">Torna all'accesso</a>
      </div></div>`;
  });
}

export async function nuovaPassword(app) {
  await caricaLoghi();
  app.innerHTML = `
    <div class="wrap">
      <section class="login-shell">
        ${lato('Nuova password', 'Scegli una nuova password per il tuo account del circuito.')}
        <section class="login-panel">
          <div class="login-heading"><span class="eyebrow-dark">Recupero accesso</span><h2>Imposta la password</h2></div>
          <form id="f-np" novalidate>
            ${campoPassword('np-pass', 'Nuova password', 'new-password', 'aria-describedby="password-help"')}${aiutoPassword()}</div>
            ${campoPassword('np-pass2', 'Ripeti password', 'new-password')}<div id="password-match" class="password-match" aria-live="polite">Ripeti la password per verificarla.</div></div>
            <p class="form-error" id="np-err" role="alert" hidden></p>
            <button class="btn login-submit" type="submit">Salva password</button>
          </form>
        </section>
      </section>
    </div>`;
  collegaOcchi(app);
  collegaRegole(app, 'np-pass', 'np-pass2');
  $('#f-np').addEventListener('submit', async e => {
    e.preventDefault();
    const p = $('#np-pass').value, err = $('#np-err');
    if (!passwordValida(p)) { err.textContent = 'La password non rispetta ancora tutti i requisiti indicati.'; err.hidden = false; return; }
    if (p !== $('#np-pass2').value) { err.textContent = 'Le due password non coincidono.'; err.hidden = false; return; }
    const { error } = await sb.auth.updateUser({ password: p });
    if (error) { err.textContent = messaggioErrore(error); err.hidden = false; return; }
    toast('Password aggiornata.');
    location.hash = '#area';
  });
}
