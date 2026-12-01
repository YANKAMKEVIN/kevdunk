/**
 * Caméra perspective fixe placée derrière la ligne médiane, légèrement
 * plongeante vers le panier. Fixe = le décor statique est pré-rendu une fois.
 */
export interface Camera {
  x: number;
  y: number;
  z: number;
  pitch: number;
  focal: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

export interface Projected {
  x: number;
  y: number;
  /** Pixels par mètre à cette profondeur. */
  s: number;
  depth: number;
}

export function project(c: Camera, x: number, y: number, z: number): Projected {
  const dx = x - c.x;
  const dy = y - c.y;
  const dz = z - c.z;
  const cos = Math.cos(c.pitch);
  const sin = Math.sin(c.pitch);
  const depth = Math.max(0.05, -dy * cos - dz * sin);
  const up = dy * sin + dz * cos;
  const s = c.focal / depth;
  return { x: c.cx + dx * s, y: c.cy - up * s, s, depth };
}

/**
 * Caméra ajustée à l'écran : en paysage, le terrain occupe toute la largeur
 * à mi-profondeur (les coins avant peuvent sortir du cadre) ; en portrait,
 * la caméra recule pour garder la largeur du terrain.
 */
export function makeCamera(width: number, height: number): Camera {
  const portrait = height > width * 1.05;
  const c: Camera = { x: 0, y: portrait ? 18 : 17.2, z: portrait ? 7.5 : 5.6, pitch: 0, focal: 1, cx: width / 2, cy: height / 2, width, height };
  c.pitch = Math.atan2(c.z - 1.5, c.y - 5);
  const fitY = portrait ? 8.5 : 9.5;
  const l = project(c, -7.5, fitY, 0);
  const r = project(c, 7.5, fitY, 0);
  const fw = (width * (portrait ? 1.12 : 1.02)) / (r.x - l.x);
  const top = project(c, 0, 0.9, 4.3);
  const bottom = project(c, 0, portrait ? 13.5 : 11.5, 0);
  const fh = (height * (portrait ? 0.75 : 0.8)) / (bottom.y - top.y);
  c.focal = Math.min(fw, fh);
  const t2 = project(c, 0, 0.9, 4.3);
  c.cy += (portrait ? height * 0.3 : height * 0.13) - t2.y;
  return c;
}
