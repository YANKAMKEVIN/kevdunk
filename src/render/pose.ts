/**
 * Postures des joueurs : chaque geste (course, dribble, défense, tir, dunk, contre, interception,
 * célébration…) donne des cibles pour les pieds et les mains, en fractions de la taille du joueur.
 * Genoux et coudes se placent par cinématique inverse à deux os. Fonctions pures, testées ;
 * actors.ts les dessine.
 */
import type { Action } from '../match/types';

export interface PoseInput {
  action: Action;
  /** Vitesse au sol (m/s). */
  speed: number;
  /** Sens du déplacement à l'écran : -1 vers la gauche, 1 vers la droite, 0 en profondeur. */
  moveX: number;
  /** Hauteur des pieds au-dessus du sol (m). */
  z: number;
  /** Côté de la main forte à l'écran (1 à droite, -1 à gauche). */
  side: 1 | -1;
  holder: boolean;
  /** L'autre équipe a le ballon : le joueur défend. */
  defending: boolean;
  /** Phase de course (radians) et horloge (s). */
  phase: number;
  time: number;
}

export interface Limb {
  /** Décalage horizontal (fraction de la taille ; positif vers la droite de l'écran). */
  dx: number;
  /** Pour une main : décalage vertical depuis l'épaule (positif vers le bas). Pour un pied : hauteur levée. */
  dy: number;
}

export interface Pose {
  /** Penché du buste : décalage des épaules (fraction de la taille). */
  lean: number;
  /** Bassin abaissé (fraction de la taille). */
  crouch: number;
  /** Petit rebond de tout le corps (fraction de la taille, vers le haut). */
  hop: number;
  /** Tête baissée (fraction de la taille). */
  head: number;
  footL: Limb;
  footR: Limb;
  handL: Limb;
  handR: Limb;
}

const repos = (): Pose => ({
  lean: 0,
  crouch: 0,
  hop: 0,
  head: 0,
  footL: { dx: -0.065, dy: 0 },
  footR: { dx: 0.065, dy: 0 },
  handL: { dx: -0.05, dy: 0.3 },
  handR: { dx: 0.05, dy: 0.3 },
});

/** Posture d'un joueur à un instant donné. */
export function poseOf(i: PoseInput): Pose {
  const p = repos();
  const fort = i.side === 1 ? p.handR : p.handL;
  const faible = i.side === 1 ? p.handL : p.handR;
  const air = i.z > 0.05;
  switch (i.action) {
    case 'windup': {
      // Tir : ballon au-dessus de la tête, coudes fléchis ; fléchi au sol, tendu en l'air.
      p.crouch = air ? 0 : 0.07;
      fort.dx = i.side * 0.03;
      fort.dy = -0.3;
      faible.dx = -i.side * 0.01;
      faible.dy = -0.24;
      break;
    }
    case 'dunk': {
      // Dunk : bras fort tendu vers l'arceau, l'autre en balancier, genoux remontés.
      p.lean = i.side * 0.04;
      fort.dx = i.side * 0.1;
      fort.dy = -0.4;
      faible.dx = -i.side * 0.24;
      faible.dy = 0.02;
      p.footL.dy = i.side === 1 ? 0.2 : 0.11;
      p.footR.dy = i.side === 1 ? 0.11 : 0.2;
      p.footL.dx += i.side * 0.03;
      p.footR.dx += i.side * 0.03;
      break;
    }
    case 'jump': {
      // Contre : un bras tendu tout en haut, jambes légèrement groupées.
      fort.dx = i.side * 0.05;
      fort.dy = -0.42;
      faible.dx = -i.side * 0.16;
      faible.dy = -0.06;
      p.footL.dy = 0.05;
      p.footR.dy = 0.09;
      break;
    }
    case 'steal': {
      // Interception : fente et bras tendu vers le ballon.
      p.crouch = 0.09;
      p.lean = i.side * 0.07;
      fort.dx = i.side * 0.34;
      fort.dy = 0.1;
      faible.dx = -i.side * 0.14;
      faible.dy = 0.2;
      (i.side === 1 ? p.footR : p.footL).dx += i.side * 0.1;
      break;
    }
    case 'stunned': {
      // Sonné : bras qui battent, buste qui tangue.
      const w = Math.sin(i.time * 14);
      p.crouch = 0.05;
      p.lean = w * 0.04;
      p.handL = { dx: -0.24, dy: 0.12 + w * 0.08 };
      p.handR = { dx: 0.24, dy: 0.12 - w * 0.08 };
      break;
    }
    case 'celebrate': {
      // Joie : bras en V et petits sauts.
      p.hop = Math.abs(Math.sin(i.time * 8)) * 0.06;
      p.handL = { dx: -0.2, dy: -0.34 };
      p.handR = { dx: 0.2, dy: -0.34 };
      break;
    }
    case 'sulk': {
      // Dépit : tête basse, mains sur les hanches.
      p.head = 0.025;
      p.crouch = 0.02;
      p.handL = { dx: -0.1, dy: 0.26 };
      p.handR = { dx: 0.1, dy: 0.26 };
      break;
    }
    default: {
      const run = Math.min(1, i.speed / 3);
      if (air) {
        // En l'air sans geste : bras écartés pour l'équilibre.
        p.handL = { dx: -0.2, dy: 0.08 };
        p.handR = { dx: 0.2, dy: 0.08 };
        p.footL.dy = 0.04;
        break;
      }
      // Foulée : un pied se lève pendant que l'autre pousse ; le buste penche dans la course.
      const s = Math.sin(i.phase);
      const c = Math.cos(i.phase);
      p.footL.dy = Math.max(0, s) * 0.11 * run;
      p.footR.dy = Math.max(0, -s) * 0.11 * run;
      p.footL.dx += c * 0.07 * run * i.moveX;
      p.footR.dx -= c * 0.07 * run * i.moveX;
      p.lean = i.moveX * 0.045 * run;
      p.crouch = 0.02 * run;
      p.hop = Math.abs(c) * 0.018 * run;
      p.handL = { dx: -0.07 - 0.03 * run, dy: 0.28 - 0.1 * run + s * 0.06 * run };
      p.handR = { dx: 0.07 + 0.03 * run, dy: 0.28 - 0.1 * run - s * 0.06 * run };
      if (i.defending) {
        // Défense : jambes fléchies et écartées, bras larges.
        p.crouch = 0.045;
        p.footL.dx -= 0.055;
        p.footR.dx += 0.055;
        p.handL = { dx: -0.27, dy: 0.1 + s * 0.02 };
        p.handR = { dx: 0.27, dy: 0.1 - s * 0.02 };
      } else if (i.holder) {
        // Dribble : main forte basse sur le ballon, l'autre bras protège.
        p.crouch = Math.max(p.crouch, 0.04);
        const main = { dx: i.side * 0.15, dy: 0.27 + Math.sin(i.time * 9) * 0.03 };
        const garde = { dx: -i.side * 0.17, dy: 0.16 };
        p.handR = i.side === 1 ? main : garde;
        p.handL = i.side === 1 ? garde : main;
      } else if (run < 0.15) {
        // Au repos : respiration.
        p.hop = (Math.sin(i.time * 2.4) + 1) * 0.004;
      }
    }
  }
  return p;
}

/**
 * Articulation d'un membre à deux os (genou, coude) entre l'attache `a` et l'extrémité `b`. Si la cible
 * est hors de portée, le membre se tend vers elle. `sens` choisit le côté du pli (1 ou -1).
 * Renvoie l'articulation et l'extrémité réellement atteinte.
 */
export function plier(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, sens: number): { jx: number; jy: number; ex: number; ey: number } {
  let dx = bx - ax;
  let dy = by - ay;
  let d = Math.hypot(dx, dy);
  const max = (l1 + l2) * 0.999;
  const min = Math.abs(l1 - l2) + 1e-6;
  if (d < 1e-6) {
    dx = 0;
    dy = 1;
    d = 1;
  }
  const dd = Math.max(min, Math.min(max, d));
  const ux = dx / d;
  const uy = dy / d;
  const ex = ax + ux * dd;
  const ey = ay + uy * dd;
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  return { jx: ax + ux * a - uy * h * sens, jy: ay + uy * a + ux * h * sens, ex, ey };
}

/** Points gardés pour la traînée du ballon. */
export const TRAINEE_POINTS = 9;

/**
 * Traînée du ballon : visible en tir et en passe seulement. Rend, pour le point `i` sur `n` (0 = le plus
 * ancien), son rayon (fraction du ballon) et son opacité ; rien quand le ballon est tenu ou libre.
 */
export function trainee(kind: 'held' | 'pass' | 'shot' | 'loose' | 'net', i: number, n: number, feu: boolean): { r: number; alpha: number } | null {
  if ((kind !== 'shot' && kind !== 'pass') || n < 2) return null;
  const k = (i + 1) / n;
  return { r: 0.35 + 0.6 * k, alpha: k * k * (feu ? 0.6 : kind === 'shot' ? 0.4 : 0.25) };
}
