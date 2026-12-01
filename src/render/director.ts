/**
 * Réalisation du match, façon retransmission : en portrait, la caméra cadre plus serré et suit l'action
 * (le terrain remplit l'écran au lieu d'en occuper le tiers) ; sur un dunk, un contre ou le panier de la
 * victoire, coup de zoom vers le cercle et ralenti. Tout passe par une transformation 2D de l'image finale :
 * le décor pré-rendu n'est jamais recalculé. Courbes pures et testées.
 */

export interface View {
  /** Agrandissement autour du coin haut-gauche après décalage (≥ 1). */
  zoom: number;
  /** Décalage en px CSS : écran = point × zoom + (ox, oy). */
  ox: number;
  oy: number;
}

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const smooth = (k: number): number => { const t = clamp(k, 0, 1); return t * t * (3 - 2 * t); };

/** Cadre de repos selon le format : serré en portrait (on suit l'action), presque large en paysage. */
export function baseZoom(w: number, h: number): number {
  const ratio = h / Math.max(1, w);
  if (ratio <= 1.05) return 1.03;
  return clamp(1 + (ratio - 1.05) * 0.42, 1.03, 1.42);
}

/**
 * Cadre qui met le point (fx, fy) — en px de l'image non zoomée — au point d'ancrage (ax, ay) de l'écran,
 * sans jamais laisser voir le bord de l'image.
 */
export function frameOn(zoom: number, fx: number, fy: number, w: number, h: number, ax = w / 2, ay = h / 2): View {
  const z = Math.max(1, zoom);
  const ox = clamp(ax - fx * z, w - w * z, 0);
  const oy = clamp(ay - fy * z, h - h * z, 0);
  return { zoom: z, ox, oy };
}

/** Vitesse du temps pendant un ralenti de `total` s dont il reste `left` s : 0,35, puis retour en douceur. */
export function slowScale(left: number, total: number): number {
  if (left <= 0 || total <= 0) return 1;
  const out = Math.min(0.3, total / 2);
  return left >= out ? 0.35 : 1 - 0.65 * (left / out);
}

/** Hauteur du saut (0 … 1) d'un spectateur du toit : ils sautent l'un après l'autre, en vague. */
export function crowdJump(cheer: number, i: number, t: number): number {
  if (cheer <= 0) return 0;
  return clamp(cheer, 0, 1) * Math.max(0, Math.sin(t * 10 - i * 0.7));
}

/** Hauteur de l'écran où l'action est cadrée : plus bas en portrait, où le haut est pris par le décor. */
export function anchorY(w: number, h: number): number {
  return h > w * 1.05 ? 0.5 : 0.42;
}

export type Moment = 'dunk' | 'contre' | 'victoire' | 'panier2';

export class Director {
  private fx = -1;
  private fy = -1;
  private punch = 0;
  private punchMax = 0;
  private px = 0;
  private py = 0;
  private slowLeft = 0;
  private slowTotal = 0;
  /** Enthousiasme du public du toit (0 … 1). */
  cheer = 0;
  /** Effets coupés (IA en accéléré, mouvements réduits) : cadre fixe, pas de ralenti. */
  calm = false;

  /** Un temps fort ; (x, y) = point de l'écran (image non zoomée) à mettre en valeur. */
  moment(kind: Moment, x: number, y: number): void {
    this.cheer = Math.max(this.cheer, kind === 'panier2' ? 0.7 : 1);
    if (this.calm) return;
    this.px = x;
    this.py = y;
    this.punchMax = kind === 'panier2' ? 0.08 : kind === 'contre' ? 0.14 : 0.24;
    this.punch = 1;
    const slow = kind === 'victoire' ? 1.4 : kind === 'dunk' ? 0.75 : kind === 'contre' ? 0.5 : 0;
    if (slow > 0) { this.slowTotal = slow; this.slowLeft = slow; }
  }

  /** Le public applaudit (panier ordinaire). */
  applause(level: number): void { this.cheer = Math.max(this.cheer, level); }

  get timeScale(): number { return this.calm ? 1 : slowScale(this.slowLeft, this.slowTotal); }
  get slowing(): boolean { return !this.calm && this.slowLeft > 0; }

  /** dt réel ; (tx, ty) = point à suivre (balle), en px de l'image non zoomée. */
  update(dt: number, tx: number, ty: number): void {
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.punch = Math.max(0, this.punch - dt * (this.slowLeft > 0 ? 0.35 : 1.5));
    this.cheer = Math.max(0, this.cheer - dt * 0.6);
    if (this.fx < 0) { this.fx = tx; this.fy = ty; }
    const k = Math.min(1, dt * 3.2);
    this.fx += (tx - this.fx) * k;
    this.fy += (ty - this.fy) * k;
  }

  view(w: number, h: number): View {
    const base = baseZoom(w, h);
    if (this.calm) return frameOn(base, w / 2, h * 0.45, w, h);
    const p = smooth(this.punch);
    const zoom = base * (1 + this.punchMax * p);
    const fx = this.fx < 0 ? w / 2 : this.fx;
    const fy = this.fy < 0 ? h / 2 : this.fy;
    // Sans temps fort, on suit la balle à l'horizontale et on garde le panier dans le haut du cadre.
    const followX = fx + (this.px - fx) * p;
    const followY = (fy * 0.35 + h * 0.36 * 0.65) + (this.py - (fy * 0.35 + h * 0.36 * 0.65)) * p;
    return frameOn(zoom, followX, followY, w, h, w / 2, h * (anchorY(w, h) + 0.06 * p));
  }
}
