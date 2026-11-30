// Logica del torneo: gironi, punteggi, tabellone, piazzamenti.
// Nessuna dipendenza dal browser: testabile con Node.

/** Valida un singolo set di tennistavolo (a 11, scarto di 2). */
export function setValido(a, b) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;
  const max = Math.max(a, b), min = Math.min(a, b);
  if (max < 11) return false;
  if (max === 11) return min <= 9;
  return max - min === 2;
}

/**
 * Esito di una partita dai set.
 * sets: [[11,7],[9,11],...] ; setVincenti: 2 (al meglio di 3) o 3 (al meglio di 5)
 */
export function esitoPartita(sets, setVincenti = 2) {
  let s1 = 0, s2 = 0, p1 = 0, p2 = 0;
  for (let i = 0; i < sets.length; i++) {
    const [a, b] = sets[i];
    if (!setValido(a, b)) return { valido: false, errore: `Set ${i + 1}: punteggio non valido (${a}-${b})` };
    if (s1 === setVincenti || s2 === setVincenti) return { valido: false, errore: 'Ci sono set in più dopo la fine della partita' };
    if (a > b) s1++; else s2++;
    p1 += a; p2 += b;
  }
  if (s1 < setVincenti && s2 < setVincenti) return { valido: false, errore: `Servono ${setVincenti} set vinti per chiudere la partita` };
  return { valido: true, s1, s2, p1, p2, vincitore: s1 > s2 ? 1 : 2 };
}

/** Numero di gironi: gironi da massimo `dim` giocatori, mai sotto i 3 se evitabile. */
export function numeroGironi(n, dim = 4) {
  if (n <= 0) return 0;
  let g = Math.ceil(n / dim);
  while (g > 1 && n / g < 3) g--;
  return g;
}

/**
 * Distribuisce i giocatori nei gironi separando il più possibile i compagni di società.
 * giocatori: [{id, societa_id}]
 */
export function creaGironi(giocatori, dim = 4, random = Math.random) {
  const g = numeroGironi(giocatori.length, dim);
  if (g === 0) return [];
  // mescola, poi ordina per società più numerose prima
  const mescolati = [...giocatori].map(x => [random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const conteggio = {};
  for (const x of mescolati) conteggio[x.societa_id] = (conteggio[x.societa_id] || 0) + 1;
  mescolati.sort((a, b) => conteggio[b.societa_id] - conteggio[a.societa_id] || (a.societa_id > b.societa_id ? 1 : a.societa_id < b.societa_id ? -1 : 0));
  const gironi = Array.from({ length: g }, () => []);
  for (const x of mescolati) {
    const minSize = Math.min(...gironi.map(gr => gr.length));
    let best = -1, bestSame = Infinity;
    for (let i = 0; i < g; i++) {
      if (gironi[i].length !== minSize) continue;
      const same = gironi[i].filter(y => y.societa_id === x.societa_id).length;
      if (same < bestSame) { best = i; bestSame = same; }
    }
    gironi[best].push(x);
  }
  return gironi;
}

/** Calendario all'italiana (metodo del cerchio). Ritorna [{turno, a, b}]. */
export function roundRobin(ids) {
  const lista = [...ids];
  if (lista.length < 2) return [];
  if (lista.length % 2) lista.push(null);
  const n = lista.length, out = [];
  for (let t = 0; t < n - 1; t++) {
    for (let i = 0; i < n / 2; i++) {
      const a = lista[i], b = lista[n - 1 - i];
      if (a !== null && b !== null) out.push({ turno: t + 1, a, b });
    }
    lista.splice(1, 0, lista.pop());
  }
  return out;
}

/**
 * Classifica di un girone.
 * partite: [{g1, g2, sets, vincitore}] (vincitore = id o null)
 * Criteri: vittorie, scontro diretto (solo se in parità in due), quoziente set, quoziente punti.
 */
export function classificaGirone(ids, partite) {
  const r = Object.fromEntries(ids.map(id => [id, { id, giocate: 0, vinte: 0, perse: 0, setV: 0, setP: 0, puntiV: 0, puntiP: 0 }]));
  for (const p of partite) {
    if (!p.vincitore || !r[p.g1] || !r[p.g2]) continue;
    const a = r[p.g1], b = r[p.g2];
    a.giocate++; b.giocate++;
    if (p.vincitore === p.g1) { a.vinte++; b.perse++; } else { b.vinte++; a.perse++; }
    for (const [x, y] of p.sets || []) {
      if (x > y) { a.setV++; b.setP++; } else { b.setV++; a.setP++; }
      a.puntiV += x; a.puntiP += y; b.puntiV += y; b.puntiP += x;
    }
  }
  const q = (v, p) => (p === 0 ? (v > 0 ? Infinity : 0) : v / p);
  const righe = Object.values(r);
  righe.sort((a, b) => {
    if (b.vinte !== a.vinte) return b.vinte - a.vinte;
    const pari = righe.filter(x => x.vinte === a.vinte);
    if (pari.length === 2) {
      const sd = partite.find(p => p.vincitore && ((p.g1 === a.id && p.g2 === b.id) || (p.g1 === b.id && p.g2 === a.id)));
      if (sd) return sd.vincitore === a.id ? -1 : 1;
    }
    const qs = q(b.setV, b.setP) - q(a.setV, a.setP);
    if (qs && !Number.isNaN(qs)) return qs;
    const qp = q(b.puntiV, b.puntiP) - q(a.puntiV, a.puntiP);
    if (qp && !Number.isNaN(qp)) return qp;
    return 0;
  });
  righe.forEach((x, i) => (x.posizione = i + 1));
  return righe;
}

/** Ordine standard delle teste di serie in un tabellone di dimensione `size` (potenza di 2). */
export function ordineTabellone(size) {
  let pos = [1];
  while (pos.length < size) {
    const n = pos.length * 2;
    pos = pos.flatMap(s => [s, n + 1 - s]);
  }
  return pos;
}

/**
 * Crea il primo turno del tabellone.
 * qualificati: array di gironi, ciascuno con gli id già ordinati per posizione (es. [[A1,A2],[B1,B2]])
 * Ritorna { size, turni, primoTurno: [{g1, g2}] } con null per i bye.
 */
export function creaTabellone(qualificati) {
  // teste di serie: tutti i primi (A, B, C...), poi i secondi in ordine inverso, ecc.
  const seeds = [];
  const maxPos = Math.max(0, ...qualificati.map(g => g.length));
  for (let p = 0; p < maxPos; p++) {
    const ordine = qualificati.map((g, i) => i);
    if (p % 2 === 1) ordine.reverse();
    for (const i of ordine) if (qualificati[i][p] != null) seeds.push({ id: qualificati[i][p], girone: i });
  }
  const n = seeds.length;
  if (n < 2) return { size: n, turni: 0, primoTurno: [] };
  let size = 1;
  while (size < n) size *= 2;
  const ordine = ordineTabellone(size);
  const slots = ordine.map(s => seeds[s - 1] || null);
  const coppie = [];
  for (let i = 0; i < size; i += 2) coppie.push([slots[i], slots[i + 1]]);

  // evita che due giocatori dello stesso girone si incontrino al primo turno
  const stesso = c => c[0] && c[1] && c[0].girone === c[1].girone;
  for (let i = 0; i < coppie.length; i++) {
    if (!stesso(coppie[i])) continue;
    for (let j = 0; j < coppie.length; j++) {
      if (i === j || !coppie[j][1]) continue;
      const a = [coppie[i][0], coppie[j][1]], b = [coppie[j][0], coppie[i][1]];
      if (!stesso(a) && !stesso(b)) {
        const tmp = coppie[i][1]; coppie[i][1] = coppie[j][1]; coppie[j][1] = tmp;
        break;
      }
    }
  }
  return {
    size,
    turni: Math.log2(size),
    primoTurno: coppie.map(([a, b]) => ({ g1: a ? a.id : null, g2: b ? b.id : null })),
  };
}

/** Dove va il vincitore della partita (turno, ordine). */
export function prossimoSlot(turno, ordine) {
  return { turno: turno + 1, ordine: Math.floor(ordine / 2), lato: ordine % 2 === 0 ? 'g1' : 'g2' };
}

/** Nome del turno in base a quanti turni mancano alla finale. */
export function nomeTurno(turno, turniTotali) {
  const mancanti = turniTotali - turno;
  if (mancanti === 0) return 'Finale';
  if (mancanti === 1) return 'Semifinali';
  if (mancanti === 2) return 'Quarti';
  if (mancanti === 3) return 'Ottavi';
  return `${turno}° turno`;
}

/**
 * Piazzamenti finali di una categoria.
 * tabellone: partite di tabellone [{turno, ordine, g1, g2, vincitore, bye}]
 * classificheGironi: [[{id, posizione}...], ...]
 * qualificatiPerGirone: quanti passano al tabellone
 */
/**
 * Piazzamenti finali di una categoria.
 * Con spareggio=true nessuno resta a pari merito: chi esce nello stesso turno del tabellone
 * viene ordinato per (1) piazzamento di chi lo ha eliminato (perdere col vincitore vale di più),
 * (2) posizione nel girone, (3) % vittorie, (4) quoziente set, (5) quoziente punti del girone.
 * Chi non supera il girone: per posizione nel girone, poi gli stessi criteri.
 */
export function calcolaPiazzamenti(tabellone, classificheGironi, qualificatiPerGirone, spareggio = true) {
  const piazz = {};
  const eliminatoDa = {};
  const turniTot = Math.max(0, ...tabellone.map(p => p.turno));
  let entrati = 0;
  if (turniTot > 0) {
    const finale = tabellone.find(p => p.turno === turniTot);
    if (finale && finale.vincitore) {
      piazz[finale.vincitore] = 1;
      const perdente = finale.vincitore === finale.g1 ? finale.g2 : finale.g1;
      if (perdente) piazz[perdente] = 2;
    }
    for (const p of tabellone) {
      if (p.turno === turniTot || !p.vincitore || p.bye) continue;
      const perdente = p.vincitore === p.g1 ? p.g2 : p.g1;
      if (perdente) { piazz[perdente] = 2 ** (turniTot - p.turno) + 1; eliminatoDa[perdente] = p.vincitore; }
    }
    entrati = new Set(tabellone.filter(p => p.turno === 1).flatMap(p => [p.g1, p.g2]).filter(Boolean)).size;
  }
  // chi non è passato: a pari merito per posizione nel girone
  let base = entrati + 1;
  const maxPos = Math.max(0, ...classificheGironi.map(c => c.length));
  const daPos = turniTot > 0 ? qualificatiPerGirone + 1 : 1;
  for (let pos = daPos; pos <= maxPos; pos++) {
    const gruppo = classificheGironi.map(c => c.find(r => r.posizione === pos)).filter(Boolean);
    for (const r of gruppo) if (!(r.id in piazz)) piazz[r.id] = base;
    base += gruppo.length;
  }
  if (!spareggio) return piazz;

  const stat = {};
  for (const c of classificheGironi) for (const r of c) stat[r.id] = r;
  const quoz = (a, b) => (b === 0 ? (a > 0 ? Infinity : 0) : a / b);
  const chiave = id => {
    const r = stat[id] || {};
    return [
      eliminatoDa[id] != null ? (piazz[eliminatoDa[id]] ?? 999) : 999,
      r.posizione ?? 99,
      -(r.giocate ? r.vinte / r.giocate : 0),
      -quoz(r.setV || 0, r.setP || 0),
      -quoz(r.puntiV || 0, r.puntiP || 0),
    ];
  };
  const confronta = (a, b) => { const ka = chiave(a), kb = chiave(b); for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]; return 0; };
  // dal piazzamento migliore al peggiore: chi ha eliminato qualcuno ha già il suo posto definitivo
  const valori = [...new Set(Object.values(piazz))].sort((a, b) => a - b);
  for (const v of valori) {
    const gruppo = Object.keys(piazz).filter(id => piazz[id] === v);
    if (gruppo.length < 2) continue;
    gruppo.sort(confronta);
    let pos = v, prec = null;
    gruppo.forEach((id, i) => {
      // a parità assoluta di tutti i criteri resta il pari merito
      if (prec !== null && confronta(prec, id) === 0) piazz[id] = piazz[prec];
      else piazz[id] = pos + i;
      prec = id;
    });
  }
  return piazz;
}

/** Punti di circuito per piazzamento. Modificabile qui. */
// Valori predefiniti: punti solo ai primi 8. Gli admin li cambiano in Organizzazione → Circuito.
export const TABELLA_PUNTI = [
  { fino: 1, punti: 20 },
  { fino: 2, punti: 17 },
  { fino: 3, punti: 15 },
  { fino: 4, punti: 13 },
  { fino: 5, punti: 11 },
  { fino: 6, punti: 9 },
  { fino: 7, punti: 7 },
  { fino: 8, punti: 5 },
];
export const PUNTI_PARTECIPAZIONE = 0;

export function puntiPerPiazzamento(p, tabella = TABELLA_PUNTI, partecipazione = PUNTI_PARTECIPAZIONE) {
  for (const r of [...tabella].sort((a, b) => a.fino - b.fino)) if (p <= r.fino) return r.punti;
  return partecipazione;
}
