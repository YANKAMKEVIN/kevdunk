/**
 * Le filet et l'arceau qui réagissent : un vrai filet tressé (mailles en losange) qui s'étire quand le
 * ballon le traverse puis claque en remontant, un arceau qui plie sous un dunk et vibre sur un tir raté.
 * Courbes pures, testées ; le dessin est dans actors.ts.
 */

export type Secousse = 'aucune' | 'swish' | 'panier' | 'dunk' | 'arceau';

/** Durée de chaque réaction (s). */
export const DUREE: Record<Secousse, number> = { aucune: 0, swish: 0.9, panier: 0.75, dunk: 1.1, arceau: 0.6 };

/** Nombre de cordes du filet et de rangs de mailles. */
export const CORDES = 12;
export const RANGS = 4;

export interface EtatFilet {
  /** Étirement du filet vers le bas (0 = au repos, 1 = tiré de 60 %). */
  etire: number;
  /** Balancement latéral des cordes (0 … 1). */
  balance: number;
  /** Flexion de l'arceau vers le bas, en mètres. */
  flexion: number;
}

/** Temps que met le ballon à tirer le filet (s). */
const ATTAQUE = 0.07;

const REPOS: EtatFilet = { etire: 0, balance: 0, flexion: 0 };

/** Ressort amorti : 1 au départ, oscille et s'éteint (fréquence f en Hz, amortissement k par seconde). */
function ressort(t: number, f: number, k: number): number {
  return Math.exp(-k * t) * Math.cos(2 * Math.PI * f * t);
}

/**
 * État du filet t secondes après une réaction. Swish : le ballon traverse et tire le filet d'un coup
 * (montée en 70 ms), puis le filet remonte en claquant. Dunk : l'arceau plie de 9 cm et revient.
 * Arceau (tir raté) : l'arceau vibre, le filet se balance.
 */
export function etatFilet(kind: Secousse, t: number): EtatFilet {
  const d = DUREE[kind];
  if (kind === 'aucune' || t < 0 || t >= d) return REPOS;
  const fin = 1 - t / d;
  // Le ballon tire le filet en 70 ms, puis il remonte en claquant (il dépasse un peu le repos vers le haut).
  const tire = (f: number, k: number) => (t < ATTAQUE ? t / ATTAQUE : Math.max(-0.25, ressort(t - ATTAQUE, f, k)));
  switch (kind) {
    case 'swish':
      return { etire: tire(2.6, 3.2), balance: 0.35 * fin, flexion: 0 };
    case 'panier':
      return { etire: 0.7 * tire(2.6, 3.6), balance: 0.6 * fin, flexion: 0.015 * fin };
    case 'dunk':
      return { etire: tire(2.2, 2.6), balance: 0.8 * fin, flexion: 0.09 * Math.max(0, tire(3.4, 3)) };
    case 'arceau':
      return { etire: 0, balance: 0.9 * fin, flexion: 0.02 * ressort(t, 9, 5) };
    default:
      return REPOS;
  }
}

/** Le ballon est-il entré sans toucher l'arceau ? Le dunk compte à part. */
export function natureDuPanier(toucheArceau: boolean, dunk: boolean): Secousse {
  if (dunk) return 'dunk';
  return toucheArceau ? 'panier' : 'swish';
}

/**
 * Points d'une corde du filet : rang r (0 = arceau … RANGS = bas), corde i. Le filet se resserre vers le bas
 * (de 100 % à 55 % du rayon) ; deux rangs voisins sont décalés d'une demi-corde, ce qui dessine les losanges.
 * Renvoie un décalage normalisé (x en rayons d'arceau, y en hauteurs de filet).
 */
export function maille(r: number, i: number, e: EtatFilet, temps: number): { x: number; y: number; profondeur: number } {
  const k = r / RANGS;
  const a = ((i + (r % 2 ? 0.5 : 0)) / CORDES) * Math.PI * 2;
  const rayon = 1 - 0.45 * k + 0.08 * e.etire * k;
  const sway = Math.sin(temps * 16 + i * 1.7) * e.balance * 0.18 * k;
  return {
    x: Math.cos(a) * rayon + sway,
    y: k * (1 + 0.6 * e.etire),
    profondeur: Math.sin(a),
  };
}
