// Certificati medici: caricati una volta dal genitore o dalla società, validi fino alla scadenza.
// I file stanno in un archivio privato: li vedono solo chi gestisce il giocatore e gli organizzatori delle tappe a cui è iscritto.
import { sb, q } from './db.js';
import { esc, toast, modale, conferma, messaggioErrore, dataBreve } from './ui.js';

const MAX_MB = 5;

/** Il certificato più recente (per scadenza) tra quelli del giocatore. */
export function ultimoCert(certs, gid) {
  return (certs || []).filter(c => c.giocatore_id === gid).sort((a, b) => (b.scadenza || '').localeCompare(a.scadenza || ''))[0] || null;
}

/** Stato rispetto a una data (oggi, o il giorno della tappa). */
export function statoCert(cert, riferimento = new Date().toISOString().slice(0, 10)) {
  if (!cert) return 'manca';
  return cert.scadenza >= riferimento ? 'ok' : 'scaduto';
}

export function badgeCert(cert, riferimento) {
  const s = statoCert(cert, riferimento);
  if (s === 'ok') return `<span class="chip chip-ok" title="Certificato valido fino al ${esc(cert.scadenza)}">Valido fino al ${esc(dataBreve(cert.scadenza))}</span>`;
  if (s === 'scaduto') return `<span class="chip chip-err" title="Scaduto il ${esc(cert.scadenza)}">Scaduto il ${esc(dataBreve(cert.scadenza))}</span>`;
  return '<span class="chip chip-err">⚑ Senza certificato</span>';
}

export async function caricaCertificati(ids) {
  if (!ids.length) return [];
  try { return await q(sb.from('certificati_medici').select('id, giocatore_id, scadenza, nome_file, path, created_at').in('giocatore_id', ids)); }
  catch { return []; }
}

async function apri(path) {
  const { data, error } = await sb.storage.from('certificati').createSignedUrl(path, 120);
  if (error) throw error;
  window.open(data.signedUrl, '_blank', 'noopener');
}

/** Finestra di gestione. puoModificare=false: solo consultazione (organizzatori). */
export async function modaleCertificati(g, { puoModificare, fatto }) {
  const certs = (await q(sb.from('certificati_medici').select('*').eq('giocatore_id', g.id).order('scadenza', { ascending: false }))) || [];
  const oggi = new Date().toISOString().slice(0, 10);
  const nome = `${g.nome} ${g.cognome}`;
  modale(`Certificato medico · ${nome}`, `
    ${certs.length ? `<ul class="cert-list">${certs.map(c => `
      <li><div><strong>${esc(c.nome_file || 'Certificato')}</strong><small class="block muted">Scade il ${esc(dataBreve(c.scadenza))} · ${c.scadenza >= oggi ? 'valido' : 'scaduto'}</small></div>
        <div class="row-wrap"><button class="btn btn-ghost btn-sm" data-apri="${c.id}">Apri</button>${puoModificare ? `<button class="icon-btn danger" data-del="${c.id}" aria-label="Elimina certificato" title="Elimina">✕</button>` : ''}</div></li>`).join('')}</ul>`
      : '<p class="muted">Nessun certificato caricato.</p>'}
    ${puoModificare ? `
    <form id="f-cert" novalidate class="cert-form">
      <h4>Carica un nuovo certificato</h4>
      <div class="field"><label for="c-file">File <span class="opt">PDF o foto, max ${MAX_MB} MB</span></label><input id="c-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required></div>
      <div class="field"><label for="c-scad">Data di scadenza del certificato</label><input id="c-scad" type="date" required><small class="hint">Di solito un anno dalla visita. La trovi scritta sul certificato.</small></div>
      <p class="hint">Il certificato contiene dati sulla salute: lo vedono solo chi gestisce ${esc(g.nome)} e gli organizzatori delle tappe a cui è iscritto. Non è mai pubblico. Caricandolo accetti il trattamento descritto nell'informativa privacy.</p>
      <p class="form-error" id="c-err" role="alert" hidden></p>
      <div class="row-end"><button type="submit" class="btn btn-primary">Carica certificato</button></div>
    </form>` : ''}`, (el, chiudi) => {
    el.querySelectorAll('[data-apri]').forEach(b => b.addEventListener('click', async () => {
      try { await apri(certs.find(c => c.id === Number(b.dataset.apri)).path); } catch (e) { toast(messaggioErrore(e), 'error'); }
    }));
    el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      const c = certs.find(x => x.id === Number(b.dataset.del));
      if (!await conferma('Eliminare il certificato?', 'Il file verrà cancellato definitivamente.', 'Elimina', true)) return;
      try {
        await sb.storage.from('certificati').remove([c.path]);
        await q(sb.from('certificati_medici').delete().eq('id', c.id));
        chiudi(); toast('Certificato eliminato.'); fatto?.();
      } catch (e) { toast(messaggioErrore(e), 'error'); }
    }));
    el.querySelector('#f-cert')?.addEventListener('submit', async e => {
      e.preventDefault();
      const err = el.querySelector('#c-err'); err.hidden = true;
      const file = el.querySelector('#c-file').files[0], scad = el.querySelector('#c-scad').value;
      const errore = m => { err.textContent = m; err.hidden = false; };
      if (!file) return errore('Scegli il file del certificato.');
      if (file.size > MAX_MB * 1024 * 1024) return errore(`Il file è troppo grande (massimo ${MAX_MB} MB). Prova a fare una foto più leggera.`);
      if (!scad) return errore('Indica la data di scadenza.');
      if (scad < oggi) return errore('Il certificato risulta già scaduto: carica quello in corso di validità.');
      const btn = e.submitter || el.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Carico…';
      const ext = (file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'pdf';
      const path = `${g.id}/${Date.now()}.${ext}`;
      try {
        const { error } = await sb.storage.from('certificati').upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        try { await q(sb.from('certificati_medici').insert({ giocatore_id: g.id, path, nome_file: file.name.slice(0, 80), scadenza: scad })); }
        catch (ex) { await sb.storage.from('certificati').remove([path]); throw ex; }
        chiudi(); toast('Certificato caricato.'); fatto?.();
      } catch (ex) { btn.disabled = false; btn.textContent = 'Carica certificato'; errore(messaggioErrore(ex)); }
    });
  });
}
