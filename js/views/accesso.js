import { sb, sessione, elencoSocieta, impostazioni } from '../db.js';
import { esc, $, toast, messaggioErrore } from '../ui.js';

const urlRitorno = () => location.origin + location.pathname;

function inviando(btn, sì, testo) {
  btn.disabled = sì;
  if (sì) { btn.dataset.testo = btn.textContent; btn.textContent = testo; } else if (btn.dataset.testo) btn.textContent = btn.dataset.testo;
}

export async function accedi(app) {
  if (sessione.user) { location.hash = '#area'; return; }
  app.innerHTML = `
    <div class="wrap section auth">
      <div class="card auth-card">
        <h1>Accedi</h1>
        <p class="muted">Entra per iscrivere i tuoi giocatori alle tappe.</p>
        <form id="f-login" novalidate>
          <div class="field"><label for="l-email">Email</label><input id="l-email" type="email" autocomplete="email" required></div>
          <div class="field"><label for="l-pass">Password</label><input id="l-pass" type="password" autocomplete="current-password" required></div>
          <p class="form-error" id="l-err" role="alert" hidden></p>
          <button class="btn btn-primary btn-block" type="submit">Accedi</button>
        </form>
        <div class="auth-links">
          <button class="link-btn" id="l-reset">Password dimenticata?</button>
          <span>Non hai un account? <a href="#registrati">Registrati</a></span>
        </div>
      </div>
    </div>`;
  const err = $('#l-err');
  $('#f-login').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter || $('#f-login button[type=submit]');
    err.hidden = true;
    const email = $('#l-email').value.trim(), password = $('#l-pass').value;
    if (!email || !password) { err.textContent = 'Inserisci email e password.'; err.hidden = false; return; }
    inviando(btn, true, 'Accesso in corso…');
    const { error } = await sb.auth.signInWithPassword({ email, password });
    inviando(btn, false);
    if (error) { err.textContent = messaggioErrore(error); err.hidden = false; return; }
    location.hash = '#area';
  });
  $('#l-reset').addEventListener('click', async () => {
    const email = $('#l-email').value.trim();
    if (!email) { err.textContent = 'Scrivi la tua email nel campo qui sopra, poi premi di nuovo "Password dimenticata?".'; err.hidden = false; return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: urlRitorno() });
    if (error) { err.textContent = messaggioErrore(error); err.hidden = false; return; }
    toast('Ti abbiamo inviato un\'email per reimpostare la password.');
  });
}

export async function registrati(app) {
  if (sessione.user) { location.hash = '#area'; return; }
  const [societa, imp] = await Promise.all([elencoSocieta(), impostazioni()]);
  const solo = imp.solo_societa;
  app.innerHTML = `
    <div class="wrap section auth">
      <div class="card auth-card wide">
        <h1>Crea il tuo account</h1>
        <p class="muted">${solo ? 'Le iscrizioni alle tappe le fanno i responsabili delle società. Crea il tuo account da responsabile: dopo l\'abilitazione potrai iscrivere i tuoi ragazzi.' : 'Serve una sola volta: poi potrai aggiungere i giocatori e iscriverli alle tappe.'}</p>
        <form id="f-reg" novalidate>
          <fieldset class="field">
            <legend>Ti registri come</legend>
            <div class="choice-row">
              <label class="choice"><input type="radio" name="ruolo" value="responsabile" ${solo ? 'checked' : ''}><span><strong>Responsabile di società</strong><small>Iscrivo i ragazzi della mia società</small></span></label>
              <label class="choice"><input type="radio" name="ruolo" value="genitore" ${solo ? '' : 'checked'}><span><strong>Genitore</strong><small>${solo ? 'Inserisco i dati di mio figlio: lo iscrive la società' : 'Iscrivo mio figlio o mia figlia'}</small></span></label>
            </div>
          </fieldset>
          <div class="grid-2">
            <div class="field"><label for="r-nome">Nome</label><input id="r-nome" autocomplete="given-name" required></div>
            <div class="field"><label for="r-cognome">Cognome</label><input id="r-cognome" autocomplete="family-name" required></div>
          </div>
          <div class="grid-2">
            <div class="field"><label for="r-email">Email</label><input id="r-email" type="email" autocomplete="email" required></div>
            <div class="field"><label for="r-tel">Telefono <span class="opt">facoltativo</span></label><input id="r-tel" type="tel" autocomplete="tel"></div>
          </div>
          <div class="field">
            <label for="r-soc">Società</label>
            <select id="r-soc" required>
              <option value="">Scegli la società…</option>
              ${societa.map(s => `<option value="${s.id}">${esc(s.nome)}</option>`).join('')}
              <option value="nuova">La mia società non è in elenco</option>
            </select>
          </div>
          <div class="grid-2" id="r-nuova" hidden>
            <div class="field"><label for="r-soc-nome">Nome della società</label><input id="r-soc-nome"></div>
            <div class="field"><label for="r-soc-citta">Città</label><input id="r-soc-citta"></div>
          </div>
          <p class="hint" id="r-resp-hint" ${solo ? '' : 'hidden'}>Gli account da responsabile vengono abilitati dagli organizzatori. Nel frattempo puoi già inserire i giocatori della tua società.</p>
          <div class="field"><label for="r-pass">Password</label><input id="r-pass" type="password" autocomplete="new-password" minlength="8" required><small class="hint">Almeno 8 caratteri.</small></div>
          <label class="check"><input type="checkbox" id="r-privacy"> <span>Ho letto l'<a href="#privacy" target="_blank">informativa privacy</a> e dichiaro di essere genitore/tutore del giocatore o responsabile autorizzato della società.</span></label>
          <p class="form-error" id="r-err" role="alert" hidden></p>
          <button class="btn btn-primary btn-block" type="submit">Crea account</button>
        </form>
        <div class="auth-links"><span>Hai già un account? <a href="#accedi">Accedi</a></span></div>
      </div>
    </div>`;

  const ruolo = () => document.querySelector('input[name=ruolo]:checked').value;
  document.querySelectorAll('input[name=ruolo]').forEach(r => r.addEventListener('change', () => { $('#r-resp-hint').hidden = ruolo() !== 'responsabile'; }));
  $('#r-soc').addEventListener('change', e => { $('#r-nuova').hidden = e.target.value !== 'nuova'; });

  const err = $('#r-err');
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
    if ($('#r-pass').value.length < 8) mancanti.push('una password di almeno 8 caratteri');
    if (mancanti.length) { err.textContent = `Manca: ${mancanti.join(', ')}.`; err.hidden = false; return; }
    if (!$('#r-privacy').checked) { err.textContent = 'Per continuare spunta la dichiarazione sulla privacy.'; err.hidden = false; return; }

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
    if (error) { err.textContent = messaggioErrore(error); err.hidden = false; return; }
    if (data.session) { location.hash = '#area'; return; }
    app.innerHTML = `
      <div class="wrap section auth"><div class="card auth-card">
        <h1>Controlla la tua email</h1>
        <p>Abbiamo inviato un link di conferma a <strong>${esc(v('#r-email') || data.user?.email || '')}</strong>. Aprilo per attivare l'account, poi potrai aggiungere i giocatori.</p>
        <p class="muted">Non la trovi? Guarda anche nella cartella spam.</p>
        <a class="btn btn-primary" href="#accedi">Vai all'accesso</a>
      </div></div>`;
  });
}

export async function nuovaPassword(app) {
  app.innerHTML = `
    <div class="wrap section auth"><div class="card auth-card">
      <h1>Imposta una nuova password</h1>
      <form id="f-np" novalidate>
        <div class="field"><label for="np-pass">Nuova password</label><input id="np-pass" type="password" autocomplete="new-password" minlength="8"></div>
        <p class="form-error" id="np-err" role="alert" hidden></p>
        <button class="btn btn-primary btn-block" type="submit">Salva password</button>
      </form>
    </div></div>`;
  $('#f-np').addEventListener('submit', async e => {
    e.preventDefault();
    const p = $('#np-pass').value, err = $('#np-err');
    if (p.length < 8) { err.textContent = 'La password deve avere almeno 8 caratteri.'; err.hidden = false; return; }
    const { error } = await sb.auth.updateUser({ password: p });
    if (error) { err.textContent = messaggioErrore(error); err.hidden = false; return; }
    toast('Password aggiornata.');
    location.hash = '#area';
  });
}
