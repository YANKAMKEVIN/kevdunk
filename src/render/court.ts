import { createRng, hashString } from '../core/rng';
import { COURT } from '../match/constants';
import type { Venue } from '../tour/crews';
import { INK, drawBackdrop, shade } from './backdrop';
import { project, type Camera } from './projection';

type Pt = [number, number, number];

/** Part de l'illustration utilisable comme décor : le haut (le bas montre son propre terrain), la gauche (son panier est à droite). */
export const PAINT_KEEP = { w: 0.6, h: 0.56, focusX: 0.27 };

/** Rectangle source de l'illustration pour couvrir une zone d'écran de w × h, sans déformer. */
export function paintCrop(iw: number, ih: number, w: number, h: number): { sx: number; sy: number; sw: number; sh: number } {
  const maxW = iw * PAINT_KEEP.w;
  const maxH = ih * PAINT_KEEP.h;
  const want = w / Math.max(1, h);
  if (maxW / maxH > want) {
    // Zone d'écran plus étroite : on recadre en largeur autour du soleil.
    const sw = maxH * want;
    const sx = Math.min(maxW - sw, Math.max(0, iw * PAINT_KEEP.focusX - sw / 2));
    return { sx, sy: 0, sw, sh: maxH };
  }
  // Zone plus large : on garde le bas de la partie retenue (ville et grillage), on rogne le haut du ciel.
  const sh = maxW / want;
  return { sx: 0, sy: maxH - sh, sw: maxW, sh };
}

function poly(g: CanvasRenderingContext2D, c: Camera, pts: readonly Pt[]): void {
  g.beginPath();
  pts.forEach(([x, y, z], i) => {
    const p = project(c, x, y, z);
    if (i === 0) g.moveTo(p.x, p.y);
    else g.lineTo(p.x, p.y);
  });
}

function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n = 40): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]);
  }
  return out;
}

/** Ordonne l'arc de gauche à droite (angles décroissants de π-a à a). */
function arcLineOrdered(): Pt[] {
  const { hoop, arcRadius, cornerX } = COURT;
  const yMeet = hoop.y + Math.sqrt(arcRadius * arcRadius - cornerX * cornerX);
  const aR = Math.atan2(yMeet - hoop.y, cornerX);
  return [[-cornerX, 0, 0], [-cornerX, yMeet, 0], ...arcPts(hoop.x, hoop.y, arcRadius, Math.PI - aR, aR, 60), [cornerX, yMeet, 0], [cornerX, 0, 0]];
}

/** Rend tout le décor statique (fond, toit, terrain, lignes, poteau) dans `g`. */
export function drawStaticScene(g: CanvasRenderingContext2D, c: Camera, v: Venue, painting: HTMLImageElement | null): void {
  const w = c.width;
  const h = c.height;
  const wallFar = project(c, 0, -2, 0);
  const horizon = project(c, 0, -2, 1.1).y;
  if (painting && painting.complete && painting.naturalWidth > 0) {
    // On ne garde que le haut gauche de l'illustration (soleil couchant, ville, grillage) : ni son propre
    // panier ni son sol peint ne doivent apparaître derrière le vrai terrain. Recadrage « cover ».
    const area = horizon + h * 0.04;
    const r = paintCrop(painting.naturalWidth, painting.naturalHeight, w, area);
    g.drawImage(painting, r.sx, r.sy, r.sw, r.sh, 0, 0, w, area);
    const fade = g.createLinearGradient(0, horizon - h * 0.25, 0, horizon);
    fade.addColorStop(0, 'rgba(20,18,26,0)');
    fade.addColorStop(1, 'rgba(20,18,26,0.55)');
    g.fillStyle = fade;
    g.fillRect(0, 0, w, horizon);
  } else {
    drawBackdrop(g, v, w, horizon);
  }
  // Dalle du toit (béton) sous et autour du terrain.
  g.fillStyle = '#24202c';
  g.fillRect(0, wallFar.y, w, h - wallFar.y);
  poly(g, c, [[-30, -2, 0], [30, -2, 0], [30, 30, 0], [-30, 30, 0]]);
  g.fill();
  // Parapet du fond + grillage.
  g.fillStyle = '#2e2836';
  poly(g, c, [[-30, -2, 0], [30, -2, 0], [30, -2, 1.1], [-30, -2, 1.1]]);
  g.fill();
  g.fillStyle = shade(v.neon, -0.55);
  poly(g, c, [[-30, -2, 1.0], [30, -2, 1.0], [30, -2, 1.1], [-30, -2, 1.1]]);
  g.fill();
  g.strokeStyle = 'rgba(244,233,216,0.13)';
  g.lineWidth = 1;
  for (let x = -16; x <= 16; x += 0.5) {
    poly(g, c, [[x, -2, 1.1], [x + 0.5, -2, 3.4]]);
    g.stroke();
    poly(g, c, [[x + 0.5, -2, 1.1], [x, -2, 3.4]]);
    g.stroke();
  }
  // Terrain : asphalte teinté aux couleurs du crew.
  const hw = COURT.halfWidth;
  g.fillStyle = '#2b2733';
  poly(g, c, [[-hw - 0.6, -0.6, 0], [hw + 0.6, -0.6, 0], [hw + 0.6, COURT.depth + 0.6, 0], [-hw - 0.6, COURT.depth + 0.6, 0]]);
  g.fill();
  g.fillStyle = '#3a3443';
  poly(g, c, [[-hw, 0, 0], [hw, 0, 0], [hw, COURT.depth, 0], [-hw, COURT.depth, 0]]);
  g.fill();
  g.fillStyle = v.colors.primary + '1c';
  g.fill();
  // Halo des projecteurs : flaque de lumière chaude au centre, néon sur les bords.
  const mid = project(c, 0, 5, 0);
  const pool = g.createRadialGradient(mid.x, mid.y, mid.s * 0.5, mid.x, mid.y, mid.s * 11);
  pool.addColorStop(0, 'rgba(255,214,160,0.20)');
  pool.addColorStop(0.5, 'rgba(255,170,110,0.08)');
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = pool;
  g.fillRect(0, wallFar.y, w, h - wallFar.y);
  const edge = g.createLinearGradient(0, 0, w, 0);
  edge.addColorStop(0, v.neon + '30');
  edge.addColorStop(0.25, v.neon + '00');
  edge.addColorStop(0.75, v.neon + '00');
  edge.addColorStop(1, v.neon + '30');
  g.fillStyle = edge;
  g.fillRect(0, wallFar.y, w, h - wallFar.y);
  // Grain de l'asphalte, fissures.
  const rng = createRng(hashString(v.id + 'sol'));
  for (let i = 0; i < 2600; i++) {
    const p = project(c, rng.range(-hw - 0.6, hw + 0.6), rng.range(-0.6, COURT.depth + 3), 0);
    g.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)';
    const sz = Math.max(0.6, p.s * 0.03);
    g.fillRect(p.x, p.y, sz, sz * 0.6);
  }
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 1.2;
  for (let k = 0; k < 7; k++) {
    let x = rng.range(-hw, hw);
    let y = rng.range(1, COURT.depth);
    const pts: Pt[] = [[x, y, 0]];
    for (let j = 0; j < 6; j++) {
      x += rng.range(-0.7, 0.7);
      y += rng.range(-0.5, 0.5);
      pts.push([x, y, 0]);
    }
    poly(g, c, pts);
    g.stroke();
  }
  // Raquette peinte et cercle de check.
  const pw = COURT.paintHalfWidth;
  g.fillStyle = v.colors.primary + '55';
  poly(g, c, [[-pw, 0, 0], [pw, 0, 0], [pw, COURT.paintDepth, 0], [-pw, COURT.paintDepth, 0]]);
  g.fill();
  g.fillStyle = 'rgba(255,107,26,0.12)';
  poly(g, c, [...arcLineOrdered()]);
  g.closePath();
  g.fill();
  // Lignes.
  const lw = (p: number): number => Math.max(1.5, p * 0.06);
  const line = (pts: Pt[], closed = false, color = 'rgba(244,233,216,0.85)'): void => {
    g.strokeStyle = color;
    g.lineWidth = lw(project(c, 0, 7, 0).s);
    poly(g, c, pts);
    if (closed) g.closePath();
    g.stroke();
  };
  line([[-hw, 0, 0], [hw, 0, 0], [hw, COURT.depth, 0], [-hw, COURT.depth, 0]], true);
  line(arcLineOrdered(), false, '#ff6b1a');
  line([[-pw, 0, 0], [-pw, COURT.paintDepth, 0], [pw, COURT.paintDepth, 0], [pw, 0, 0]]);
  line(arcPts(0, COURT.paintDepth, 1.8, Math.PI, 0, 30).reverse());
  line(arcPts(0, COURT.hoop.y, 1.25, 0, Math.PI, 30));
  line(arcPts(COURT.checkPoint.x, COURT.depth, 1.8, Math.PI, Math.PI * 2, 30));
  // Poteau du panier.
  const base = project(c, 0, -0.5, 0);
  const top = project(c, 0, -0.5, 3.95);
  g.strokeStyle = INK;
  g.lineWidth = Math.max(4, base.s * 0.16);
  g.beginPath();
  g.moveTo(base.x, base.y);
  g.lineTo(top.x, top.y);
  g.stroke();
  g.strokeStyle = '#3a3442';
  g.lineWidth = Math.max(2.5, base.s * 0.1);
  g.stroke();
  const arm = project(c, 0, 0.9, 3.5);
  g.beginPath();
  g.moveTo(top.x, top.y);
  g.lineTo(arm.x, arm.y);
  g.stroke();
}
