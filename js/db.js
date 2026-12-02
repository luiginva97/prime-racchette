import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

/** Stato della sessione condiviso da tutte le pagine. */
export const sessione = { user: null, profilo: null, organizzatrice: false };

export async function caricaSessione() {
  const { data } = await sb.auth.getSession();
  sessione.user = data.session?.user || null;
  sessione.profilo = null;
  sessione.organizzatrice = false;
  if (sessione.user) {
    const { data: p } = await sb.from('profili').select('*').eq('id', sessione.user.id).maybeSingle();
    sessione.profilo = p;
    await completaSocietaNuova();
    if (p?.societa_id && p.ruolo === 'responsabile' && p.approvato) {
      const { data: s } = await sb.from('societa').select('organizzatrice').eq('id', p.societa_id).maybeSingle();
      sessione.organizzatrice = !!s?.organizzatrice;
    }
  }
  return sessione;
}

// Se in registrazione è stata indicata una società non in elenco, la crea al primo accesso.
async function completaSocietaNuova() {
  const p = sessione.profilo, meta = sessione.user?.user_metadata || {};
  if (!p || p.societa_id || !meta.societa_nuova) return;
  const nome = meta.societa_nuova.trim();
  let { data: s } = await sb.from('societa').select('id').ilike('nome', nome).maybeSingle();
  if (!s) {
    const r = await sb.from('societa').insert({ nome, citta: meta.societa_citta || null }).select('id').single();
    s = r.data;
  }
  if (s) {
    await sb.from('profili').update({ societa_id: s.id }).eq('id', p.id);
    p.societa_id = s.id;
  }
}

export const isAdmin = () => sessione.profilo?.ruolo === 'admin';
export const isResponsabile = () => sessione.profilo?.ruolo === 'responsabile' && sessione.profilo?.approvato;
/** Responsabile approvato di una società organizzatrice: gestisce le tappe della sua società. */
export const isOrganizzatore = () => isResponsabile() && sessione.organizzatrice;
export const puoOrganizzare = () => isAdmin() || isOrganizzatore();

export async function q(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

let cacheSocieta = null;
export async function elencoSocieta(forza = false) {
  if (!cacheSocieta || forza) cacheSocieta = await q(sb.from('societa').select('*').order('nome'));
  return cacheSocieta;
}

let cacheCategorie = null;
export async function elencoCategorie(forza = false) {
  if (!cacheCategorie || forza) cacheCategorie = await q(sb.from('categorie').select('*').order('ordine').order('nome'));
  return cacheCategorie;
}

export const STATI_FITET = {
  non_tesserato: 'Non tesserato FITeT',
  non_classificato: 'Tesserato FITeT senza classifica',
  fuori_quadro: 'Tesserato FITeT fuori quadro',
  classificato: 'Tesserato FITeT con classifica',
};

let cacheImpostazioni = null;
export async function impostazioni(forza = false) {
  if (!cacheImpostazioni || forza) cacheImpostazioni = (await q(sb.from('impostazioni').select('*').eq('id', 1).maybeSingle())) || { solo_societa: false, tabella_punti: null, punti_partecipazione: 0 };
  return cacheImpostazioni;
}

/** Chi è collegato può iscrivere giocatori? */
export async function puoIscrivere() {
  if (!sessione.user) return false;
  if (isAdmin() || isResponsabile()) return true;
  return !(await impostazioni()).solo_societa;
}

export function categoriaSuggerita(categorie, anno) {
  if (!anno) return null;
  return categorie.find(c => (c.anno_da == null || anno >= c.anno_da) && (c.anno_a == null || anno <= c.anno_a)) || null;
}

/** Un giocatore può giocare nella sua categoria o in una superiore, mai in una più piccola (nato prima dell'anno minimo). */
export function categoriaAmmessa(categoria, anno) {
  return !anno || categoria.anno_da == null || anno >= categoria.anno_da;
}

/** Nomi pubblici dei giocatori (nome + iniziale), per id. */
export async function nomiPubblici(ids) {
  const unici = [...new Set(ids.filter(Boolean))];
  if (!unici.length) return {};
  const righe = await q(sb.from('giocatori_pub').select('id, nome_pubblico, societa_id').in('id', unici));
  return Object.fromEntries(righe.map(r => [r.id, r]));
}
