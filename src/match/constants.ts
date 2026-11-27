/**
 * Géométrie du demi-terrain de streetball (mètres) et réglages du gameplay.
 * Repère : x latéral (0 = axe du panier), y profondeur depuis la ligne de fond,
 * z hauteur. Le panier est en haut de l'écran, la ligne médiane en bas.
 */
export const COURT = {
  halfWidth: 7.5,
  depth: 14,
  hoop: { x: 0, y: 1.2 },
  rimHeight: 3.05,
  rimRadius: 0.23,
  /** Rayon de l'arc : au-delà, un panier vaut 2 points (règle streetball). */
  arcRadius: 6.75,
  /** Distance de la ligne de corner (arc coupé par les couloirs). */
  cornerX: 6.6,
  /** Point de « check » : la balle repart du haut de la raquette. */
  checkPoint: { x: 0, y: 9.4 },
  paintHalfWidth: 2.45,
  paintDepth: 5.8,
} as const;

export const TUNING = {
  dt: 1 / 60,
  playerRadius: 0.38,
  baseSpeed: 4.2,
  speedPerRating: 0.22,
  turboMult: 1.42,
  turboDrain: 0.42,
  turboRegen: 0.22,
  accel: 22,
  /** Durée de la jauge de tir (secondes, 0 → 1). */
  meterTime: 0.62,
  /** Point idéal de relâche et demi-largeur de la fenêtre parfaite. */
  meterSweet: 0.82,
  perfectWindow: 0.06,
  shotClock: 14,
  checkPause: 1.1,
  scorePause: 1.25,
  jumpVel: 4.6,
  gravity: 13,
  ballGravity: 9.81,
  passSpeed: 13,
  stealRange: 1.15,
  stealCooldown: 0.9,
  blockRange: 1.35,
  dunkRange: 1.9,
  layupRange: 2.6,
  catchRange: 0.75,
  reboundReach: 0.85,
  /** Paniers d'affilée pour passer « en feu ». */
  fireStreak: 3,
  fireDuration: 28,
  maxMatchSeconds: 420,
} as const;

export function distToHoop(x: number, y: number): number {
  return Math.hypot(x - COURT.hoop.x, y - COURT.hoop.y);
}

/** Valeur d'un panier tiré depuis (x, y) : 2 au-delà de l'arc, 1 sinon. */
export function shotValue(x: number, y: number): 1 | 2 {
  if (Math.abs(x) >= COURT.cornerX && y < COURT.hoop.y + 2.6) return 2;
  return distToHoop(x, y) > COURT.arcRadius ? 2 : 1;
}

/** Le porteur est-il « sorti » au-delà de l'arc (règle du clear) ? */
export function isBeyondArc(x: number, y: number): boolean {
  return shotValue(x, y) === 2;
}

export function clampToCourt(p: { x: number; y: number }, margin = 0.3): void {
  const hw = COURT.halfWidth - margin;
  if (p.x < -hw) p.x = -hw;
  if (p.x > hw) p.x = hw;
  if (p.y < margin) p.y = margin;
  if (p.y > COURT.depth - margin) p.y = COURT.depth - margin;
}
