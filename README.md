# Circuito Prime Racchette

Portale del circuito di tornei di tennistavolo per ragazzi principianti (fuori quadro o non classificati FITeT).

## Cosa fa

- **Sito pubblico**: calendario delle tappe con locandine, pagina di ogni tappa, iscritti, gironi e tabellone in diretta, risultati, classifica del circuito, regolamento.
- **Iscrizioni online dalle società**: i responsabili di società (abilitati dagli organizzatori) inseriscono i ragazzi con la situazione FITeT (non tesserato, non classificato, fuori quadro) e li iscrivono alle tappe entro la chiusura. I giocatori classificati vengono bloccati. Un interruttore in Organizzazione → Account permette, se serve, di far iscrivere anche i genitori.
- **Controllo classifica**: gli organizzatori vedono la situazione dichiarata e il numero di tessera di ogni iscritto e la segnano come verificata. Se la società cambia i dati, la verifica decade.
- **Chiusura iscrizioni**: data di scadenza per ogni tappa (dopo quella data il sito non accetta iscrizioni) e pulsante per chiudere o riaprire subito.
- **Organizzazione** (solo admin): gestione tappe e locandine, elenco iscritti con presenze ed export CSV, generazione gironi (compagni di società separati), inserimento punteggi set per set da telefono, tabellone a eliminazione con bye, calcolo piazzamenti e punti di circuito, approvazione dei responsabili, società e categorie.

Privacy: in pubblico compaiono solo nome, iniziale del cognome e società. I dati completi sono visibili solo a chi ha inserito il giocatore, al responsabile approvato della sua società e agli organizzatori (regole RLS nel database).

## Tecnologia

- Sito statico (HTML, CSS, JavaScript), senza build: si pubblica così com'è.
- Database, accessi e file su **Supabase** (progetto `prime-racchette`, regione Francoforte).
- Hosting consigliato: **Cloudflare Pages**, collegato a questo repository.

Le chiavi in `js/config.js` sono quelle pubbliche ("publishable") pensate per stare nel browser.

## File principali

| File | Contenuto |
|---|---|
| `index.html` | Struttura della pagina |
| `css/style.css` | Grafica |
| `js/config.js` | Indirizzo Supabase, nome circuito, stagione, contatti |
| `js/torneo.js` | Logica di gara: gironi, classifiche, tabellone, punti (la tabella punti si cambia qui) |
| `js/views/` | Pagine: pubblico, accesso, area giocatori, gara, organizzazione |

## Messa online (una volta sola)

1. **GitHub**: crea un repository vuoto `prime-racchette` e caricaci questi file.
2. **Cloudflare Pages**: Workers & Pages → Create → Pages → Connect to Git → scegli il repository. Framework preset: *None*, build command vuoto, output directory `/`. Avrai un indirizzo `prime-racchette.pages.dev`.
3. **Supabase → Authentication → URL Configuration**: imposta *Site URL* con l'indirizzo definitivo del sito e aggiungilo anche in *Redirect URLs* (servono per i link di conferma email e di recupero password).
4. **Primo admin**: registrati sul sito con `sangiorgiotennistavolo@gmail.com`: l'account diventa automaticamente organizzatore. Altri organizzatori si aggiungono da Organizzazione → Account.

### Sottodominio della società (facoltativo, gratuito)

Per usare `primeracchette.ttsangiorgiolimito.it`:
1. Cloudflare Pages → progetto → Custom domains → aggiungi `primeracchette.ttsangiorgiolimito.it`.
2. Area clienti Aruba → DNS del dominio → nuovo record **CNAME**: nome `primeracchette`, valore `prime-racchette.pages.dev`.
3. Aggiorna il Site URL su Supabase con il nuovo indirizzo.

### Email

Il servizio email incluso in Supabase invia pochi messaggi l'ora. Per la stagione conviene configurare un SMTP (es. la casella Aruba della società) in Supabase → Authentication → Emails → SMTP Settings. In alternativa si può disattivare la conferma email (Authentication → Providers → Email → *Confirm email*).

### Piano gratuito Supabase

Un progetto gratuito va in pausa dopo 7 giorni senza attività (arriva un'email di avviso). Si riattiva dal pannello Supabase senza perdere dati.
