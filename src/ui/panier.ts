/**
 * Le panier compte : les points s'envolent du cercle jusqu'au tableau, qui ne bouge qu'à leur arrivée
 * (le chiffre bondit, le côté de l'équipe s'allume). Noms d'équipe raccourcis sur téléphone pour ne
 * plus être coupés. Fonctions pures, testées.
 */

/** Durée du vol des points, du cercle au tableau (ms). */
export const VOL_MS = 620;

export interface Point2 {
  x: number;
  y: number;
}

/** Position du jeton à l'avancement k (0 … 1) : un arc qui monte puis plonge vers le tableau, et rétrécit. */
export function trajetPanier(de: Point2, vers: Point2, k: number): { x: number; y: number; echelle: number } {
  const t = Math.min(1, Math.max(0, k));
  const e = t * t * (3 - 2 * t);
  const bosse = Math.sin(Math.PI * t) * Math.min(120, Math.abs(vers.x - de.x) * 0.25 + 40);
  return { x: de.x + (vers.x - de.x) * e, y: de.y + (vers.y - de.y) * e - bosse, echelle: 1.5 - 0.9 * e };
}

/** Score affiché : le vrai score moins les points encore en vol vers ce côté du tableau. */
export function scoreAffiche(reel: number, enVol: number): number {
  return Math.max(0, reel - Math.max(0, enVol));
}

/** Nom d'équipe pour un tableau étroit : sans l'article de tête (« Les Toits brûlants » → « Toits brûlants »). */
export function nomCourt(nom: string): string {
  const court = nom.replace(/^(les|la|le)\s+|^l['’]\s*/i, '').trim();
  return court.length > 0 ? court : nom;
}
