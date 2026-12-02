// Accesso e registrazione: stessa impostazione del gestionale (pannello a due colonne).
import { sb, sessione, caricaSessione, elencoSocieta, impostazioni } from '../db.js';
import { esc, $, toast, messaggioErrore, stripLoghi, organizzatrici } from '../ui.js';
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
      <div class="brand-mark"><img src="assets/logo.png" alt="Logo Circuito Prime Racchette"></div>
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
        ${lato('Prime<br>Racchette', 'Qui genitori/tutori e società iscrivono i ragazzi alle tappe del circuito e seguono gironi, tabelloni e classifica.')}
        <section class="login-panel">
          <div class="login-heading"><span class="eyebrow-dark">Area riservata</span><h2>Accedi</h2><p>Usa l'email e la password con cui ti sei registrato.</p></div>
          <form id="f-login" novalidate>
            <div class="field"><label for="l-email">Email</label><input id="l-email" type="email" autocomplete="username" placeholder="nome@esempio.it" required></div>
            ${campoPassword('l-pass', 'Password', 'current-password', 'placeholder="Inserisci la password" required')}</div>
            <p class="form-error" id="l-err" role="alert" hidden></p>
            <button class="btn login-submit" type="submit">Accedi <span aria-hidden="true">→</span></button>
          </form>
          <div class="login-divider">Non hai ancora un account?</div>
          <a class="btn btn-soft register-btn" href="#registrati">Crea un account</a>
          <button class="forgot-link" type="button" id="l-reset">Password dimenticata?</button>
          <p class="login-note">Problemi ad accedere? Scrivi agli organizzatori: trovi il contatto in fondo alla pagina.</p>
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
    if (!email) { mostraErr('Scrivi prima la tua email qui sopra, poi premi di nuovo "Password dimenticata?".'); $('#l-email').focus(); return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: urlRitorno() });
    if (error) return mostraErr(messaggioErrore(error));
    toast('Fatto: controlla la posta, ti abbiamo mandato il link per scegliere una nuova password.');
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
  const GEN = `<label class="choice"><input type="radio" name="ruolo" value="genitore" ${solo ? '' : 'checked'}><span><strong>Genitore/tutore o giocatore</strong><small>${solo ? 'Inserisco i dati del giocatore, ad esempio se sei un genitore/tutore: alle tappe lo iscrive la sua società' : 'Iscrivo un giocatore alle tappe, ad esempio se sei un genitore/tutore'}</small></span></label>`;
  const PART = `<label class="choice"><input type="radio" name="ruolo" value="partecipante" ${solo ? 'checked' : ''}><span><strong>Società partecipante</strong><small>Sono responsabile o dirigente: iscrivo alle tappe i giocatori della mia società</small></span></label>`;
  const ORG = `<label class="choice"><input type="radio" name="ruolo" value="organizzatrice"><span><strong>Società organizzatrice</strong><small>Come sopra, e in più gestisco la tappa della mia società: iscritti, gironi e risultati</small></span></label>`;
  const opzioniSoc = soloOrg => `<option value="">Scegli la società…</option>${(soloOrg ? organizzatrici(societa) : societa).map(s => `<option value="${s.id}">${esc(s.nome)}</option>`).join('')}${soloOrg ? '' : '<option value="nuova">Non è in elenco</option>'}`;
  app.innerHTML = `
    <div class="wrap">
      <section class="login-shell wide">
        ${lato('Crea il tuo account', solo
          ? 'Ai tornei iscrivono le società. Se sei il responsabile o un dirigente, registrati qui: dopo il controllo degli organizzatori potrai iscrivere i tuoi ragazzi.'
          : 'Registrati per inserire i dati di un giocatore e iscriverlo alle tappe del circuito. Se sei il responsabile di una società, puoi iscrivere tutti i tuoi giocatori.',
          ['I dati si inseriscono una volta per tutta la stagione', 'Ogni tappa si iscrive in pochi clic, fino alla chiusura', 'Gironi, tabelloni e classifica si seguono dal sito'])}
        <section class="login-panel">
          <div class="login-heading"><span class="eyebrow-dark">Nuovo account</span><h2>Registrati</h2><p>Ci vuole un minuto.</p></div>
          <p class="required-note">${R} Campi obbligatori.</p>
          <form id="f-reg" novalidate>
            <fieldset class="field">
              <legend>Chi sei? ${R}</legend>
              <div class="choice-row three">
                ${solo ? PART + GEN : GEN + PART}
                ${ORG}
              </div>
            </fieldset>
            <div class="grid-2">
              <div class="field"><label for="r-nome">Nome ${R}</label><input id="r-nome" autocomplete="given-name" maxlength="80" required></div>
              <div class="field"><label for="r-cognome">Cognome ${R}</label><input id="r-cognome" autocomplete="family-name" maxlength="80" required></div>
            </div>
            <div class="grid-2">
              <div class="field"><label for="r-email">Email ${R}</label><input id="r-email" type="email" autocomplete="email" maxlength="254" required></div>
              <div class="field"><label for="r-tel">Telefono <span class="opt">facoltativo</span></label><input id="r-tel" type="tel" autocomplete="tel"><small class="hint">Lo vedono solo gli organizzatori, per contattarti se serve</small></div>
            </div>
            <div class="field">
              <label for="r-soc" id="r-soc-label">La tua società ${R}</label>
              <select id="r-soc" required>${opzioniSoc(false)}</select>
              <small class="hint" id="r-soc-hint" hidden>Le società organizzatrici del circuito. L'account viene abilitato dagli organizzatori.</small>
            </div>
            <div id="r-nuova" hidden>
              <div class="grid-2">
                <div class="field"><label for="r-soc-nome">Nome della società ${R}</label><input id="r-soc-nome" placeholder="es. ASD Tennistavolo…"></div>
                <div class="field"><label for="r-soc-citta">Città <span class="opt">facoltativa</span></label><input id="r-soc-citta"></div>
              </div>
              <p class="hint">Gli organizzatori la aggiungono all'elenco dopo un controllo.</p>
            </div>
            ${campoPassword('r-pass', `Password ${R}`, 'new-password', 'aria-describedby="password-help" required')}${aiutoPassword()}</div>
            ${campoPassword('r-pass2', `Ripeti password ${R}`, 'new-password', 'aria-describedby="password-match" required')}<div id="password-match" class="password-match" aria-live="polite">Ripeti la password per verificarla.</div></div>
            <label class="check"><input type="checkbox" id="r-privacy"> <span>Ho letto l'<a href="#privacy" target="_blank">informativa privacy</a>. Sono il giocatore, il genitore/tutore del giocatore, oppure il responsabile della società indicata.</span></label>
            <p class="form-error" id="r-err" role="alert" hidden></p>
            <button class="btn login-submit" type="submit">Crea account <span aria-hidden="true">→</span></button>
          </form>
          <a class="forgot-link" href="#accedi">Hai già un account? Accedi</a>
        </section>
      </section>
    </div>`;

  collegaOcchi(app);
  collegaRegole(app, 'r-pass', 'r-pass2');
  $('#r-soc').addEventListener('change', e => { $('#r-nuova').hidden = e.target.value !== 'nuova'; });
  const scelta = () => document.querySelector('input[name=ruolo]:checked').value;
  const ruolo = () => (scelta() === 'genitore' ? 'genitore' : 'responsabile');
  let ultimaScelta = null;
  const aggiornaSoc = () => {
    const sc = scelta();
    $('#r-soc-label').innerHTML = `${sc === 'genitore' ? 'Società del giocatore' : 'La tua società'} ${R}`;
    const org = sc === 'organizzatrice';
    if ((ultimaScelta === 'organizzatrice') !== org || ultimaScelta === null) {
      const prima = $('#r-soc').value;
      $('#r-soc').innerHTML = opzioniSoc(org);
      if ([...$('#r-soc').options].some(o => o.value === prima)) $('#r-soc').value = prima;
      $('#r-nuova').hidden = $('#r-soc').value !== 'nuova';
    }
    $('#r-soc-hint').hidden = !org;
    ultimaScelta = sc;
  };
  document.querySelectorAll('input[name=ruolo]').forEach(r => r.addEventListener('change', aggiornaSoc));
  aggiornaSoc();

  const err = $('#r-err');
  const mostraErr = m => { err.textContent = m; err.hidden = false; };
  $('#f-reg').addEventListener('submit', async e => {
    e.preventDefault();
    err.hidden = true;
    const v = id => $(id).value.trim();
    const soc = $('#r-soc').value;
    const mancanti = [];
    if (!v('#r-nome')) mancanti.push('il nome');
    if (!v('#r-cognome')) mancanti.push('il cognome');
    if (!/^\S+@\S+\.\S+$/.test(v('#r-email'))) mancanti.push('un\'email valida');
    if (!soc) mancanti.push('la società');
    if (soc === 'nuova' && !v('#r-soc-nome')) mancanti.push('il nome della società');
    if (mancanti.length) return mostraErr(`Per continuare inserisci ${mancanti.join(', ')}.`);
    if (!passwordValida($('#r-pass').value)) return mostraErr('La password è troppo semplice: guarda i requisiti sotto il campo, quelli in verde sono a posto.');
    if ($('#r-pass').value !== $('#r-pass2').value) return mostraErr('Le due password non coincidono.');
    if (!$('#r-privacy').checked) return mostraErr('Spunta la casella sulla privacy per creare l\'account.');

    const btn = $('#f-reg button[type=submit]');
    inviando(btn, true, 'Creazione account…');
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
    if (data.session) {
      // conferma email disattivata: si entra subito
      await caricaSessione();
      toast(ruolo() === 'responsabile' ? 'Account creato. Appena gli organizzatori ti abilitano potrai iscrivere i giocatori.' : 'Account creato: ora inserisci i dati del giocatore.');
      location.hash = '#area';
      return;
    }
    app.innerHTML = `
      <div class="wrap"><div class="card login-done">
        <span class="eyebrow-dark">Account creato</span>
        <h2>Ultimo passo: conferma l'email</h2>
        <p>Ti abbiamo scritto a <strong>${esc(data.user?.email || '')}</strong>. Apri il messaggio e premi il link di conferma, poi accedi.</p>
        <p class="muted">${scelta() === 'organizzatrice' ? 'Appena un organizzatore abilita il tuo account potrai gestire le tappe della tua società e iscrivere i tuoi giocatori.' : ruolo() === 'responsabile' ? 'Puoi subito inserire i giocatori. Potrai iscriverli alle tappe appena un organizzatore abilita il tuo account.' : solo ? 'Potrai inserire i dati del giocatore. L\'iscrizione alle tappe la fa il responsabile della sua società.' : 'Potrai inserire i dati del giocatore e iscriverlo alle tappe.'} Non trovi l'email? Controlla anche nello spam.</p>
        <a class="btn" href="#accedi">Torna all'accesso</a>
      </div></div>`;
  });
}

export async function nuovaPassword(app) {
  await caricaLoghi();
  app.innerHTML = `
    <div class="wrap">
      <section class="login-shell">
        ${lato('Nuova password', 'Scegli una nuova password: da ora accederai con questa.')}
        <section class="login-panel">
          <div class="login-heading"><span class="eyebrow-dark">Recupero accesso</span><h2>Scegli la nuova password</h2></div>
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
    if (!passwordValida(p)) { err.textContent = 'La password è troppo semplice: guarda i requisiti sotto il campo.'; err.hidden = false; return; }
    if (p !== $('#np-pass2').value) { err.textContent = 'Le due password non coincidono.'; err.hidden = false; return; }
    const { error } = await sb.auth.updateUser({ password: p });
    if (error) { err.textContent = messaggioErrore(error); err.hidden = false; return; }
    toast('Password cambiata. Sei dentro.');
    location.hash = '#area';
  });
}
