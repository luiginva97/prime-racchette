// Locandina generata dai dati della tappa: da stampare (PDF) o salvare come immagine.
import { sb, q, elencoCategorie, elencoSocieta, impostazioni } from '../db.js';
import { esc, dataParti, dataLunga, caricamento, vuoto, organizzatrici, $ } from '../ui.js';
import { NOME_CIRCUITO, STAGIONE } from '../config.js';
import { categorieTappa, euro } from './pubblico.js';

const QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm';
const H2C_LIB = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/+esm';

export async function locandina(app, id, annullato) {
  app.innerHTML = `<div class="wrap section">${caricamento()}</div>`;
  const t = await q(sb.from('tappe').select('*, tappe_categorie(categoria_id, ora), organizzatore:societa_organizzatrice_id(nome, citta, logo_url)').eq('id', id).maybeSingle());
  if (annullato()) return;
  if (!t) { app.innerHTML = `<div class="wrap section">${vuoto('Tappa non trovata', '', '<a class="btn btn-primary" href="#tappe">Vedi le tappe</a>')}</div>`; return; }
  const [categorie, societa, imp] = await Promise.all([elencoCategorie(), elencoSocieta(), impostazioni()]);
  if (annullato()) return;
  const cats = categorieTappa(t, categorie);
  const d = dataParti(t.data);
  const org = organizzatrici(societa).filter(s => s.logo_url);
  const dataCl = imp.data_classifica ? dataLunga(imp.data_classifica).replace(/^\S+ /, '') : null;
  const link = `${location.origin}${location.pathname}#tappa-${t.id}`;
  const linkCorto = link.replace(/^https?:\/\//, '').replace(/\/(index\.html)?#/, '/#');

  document.body.classList.add('poster-mode');
  const via = () => { if (!location.hash.startsWith('#locandina')) { document.body.classList.remove('poster-mode'); window.removeEventListener('hashchange', via); } };
  window.addEventListener('hashchange', via);

  app.innerHTML = `
    <div class="poster-tools">
      <a href="#tappa-${t.id}" class="btn btn-ghost btn-sm">← Torna alla tappa</a>
      <span class="spacer"></span>
      <button class="btn btn-ghost btn-sm" id="png">Scarica immagine</button>
      <button class="btn btn-primary btn-sm" id="stampa">Stampa o salva PDF</button>
    </div>
    <article class="poster" id="poster">
      <header class="poster-head">
        <img src="assets/logo.png" alt="" class="poster-logo">
        <div>
          <span class="poster-kicker">Circuito giovanile di tennistavolo · ${esc(STAGIONE)}</span>
          <h1>${esc(NOME_CIRCUITO)}</h1>
        </div>
        ${t.numero_prova ? `<span class="poster-prova"><b>${t.numero_prova}ª</b>prova</span>` : ''}
      </header>

      <section class="poster-when">
        <div class="poster-date"><span class="g">${d.giorno}</span><span class="m">${esc(d.meseLungo)}</span><span class="a">${d.settimana} · ${d.anno}</span></div>
        <div class="poster-where">
          ${t.luogo ? `<strong>${esc(t.luogo)}</strong>` : ''}
          ${t.indirizzo ? `<span>${esc(t.indirizzo)}</span>` : ''}
          ${t.organizzatore?.nome ? `<span class="poster-org">${t.organizzatore.logo_url ? `<img src="${esc(t.organizzatore.logo_url)}" alt="">` : ''}Organizza ${esc(t.organizzatore.nome)}</span>` : ''}
        </div>
      </section>

      ${cats.length ? `<section class="poster-cats">
        ${cats.map(c => `<div class="poster-cat"><span class="ora">${c.ora ? `ore ${esc(c.ora)}` : ''}</span><strong>${esc(c.nome)}</strong><small>${esc(c.descrizione || '')}</small></div>`).join('')}
      </section>` : ''}

      <section class="poster-info">
        <p class="poster-chi"><strong>Aperto ai non tesserati FITeT e ai tesserati fuori quadro.</strong>${dataCl ? ` Fa testo la classifica al ${esc(dataCl)} per tutte le prove.` : ''}</p>
        <ul>
          ${t.ora_inizio ? `<li><span>Apertura palestra</span><b>ore ${esc(t.ora_inizio)}</b></li>` : ''}
          ${t.quota != null ? `<li><span>Quota di iscrizione</span><b>${esc(euro(t.quota))}</b></li>` : ''}
          ${t.scadenza_iscrizioni ? `<li><span>Chiusura iscrizioni</span><b>${esc(dataLunga(t.scadenza_iscrizioni))}</b></li>` : ''}
        </ul>
      </section>

      <section class="poster-iscr">
        <div>
          <strong>${imp.solo_societa ? 'Iscrizioni online a cura delle società' : 'Iscrizioni online'}</strong>
          <span>${imp.solo_societa ? 'I responsabili di società iscrivono i ragazzi dal sito del circuito:' : 'Genitori/tutori, giocatori e società iscrivono dal sito del circuito:'}</span>
          <span class="poster-link">${esc(linkCorto)}</span>
          ${t.contatto ? `<span>Informazioni: ${esc(t.contatto)}</span>` : ''}
        </div>
        <div class="poster-qr" id="qr" aria-hidden="true"></div>
      </section>

      ${t.premi ? `<section class="poster-premi"><span class="pp-label">Premi</span><ul>${t.premi.split(/[,;]\s*/).filter(Boolean).map(x => `<li><i aria-hidden="true">${/coppa|coppe|trofe/i.test(x) ? '🏆' : /medagli/i.test(x) ? '🏅' : '★'}</i><span>${esc(x.charAt(0).toUpperCase() + x.slice(1))}</span></li>`).join('')}</ul></section>` : ''}

      ${org.length ? `<footer class="poster-foot"><span>Un circuito organizzato da</span><div>${org.map(s => `<img src="${esc(s.logo_url)}" alt="${esc(s.nome)}" title="${esc(s.nome)}">`).join('')}</div></footer>` : ''}
    </article>`;

  // QR verso la pagina della tappa (se la libreria non si carica, la locandina resta valida col link scritto)
  import(QR_LIB).then(m => {
    const qrcode = m.default || m;
    const qr = qrcode(0, 'M'); qr.addData(link); qr.make();
    const el = $('#qr'); if (el) el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }).catch(() => { $('#qr')?.remove(); });

  $('#stampa').addEventListener('click', () => window.print());
  $('#png').addEventListener('click', async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Preparo l\'immagine…';
    try {
      const h2c = (await import(H2C_LIB)).default;
      const canvas = await h2c($('#poster'), { scale: 2, backgroundColor: '#ffffff', useCORS: true });
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `prime-racchette-${t.data}${t.numero_prova ? `-prova-${t.numero_prova}` : ''}.png`;
      document.body.appendChild(a); a.click(); a.remove();
    } catch { alert('Non sono riuscito a creare l\'immagine. Usa "Stampa o salva PDF".'); }
    b.disabled = false; b.textContent = 'Scarica immagine';
  });
}
