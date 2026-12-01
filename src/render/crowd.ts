import { createRng, hashString } from '../core/rng';
import { project, type Camera } from './projection';

/**
 * Le public du toit : une rangée de silhouettes accoudées au parapet du fond, éclairées par le néon
 * du toit. Elles sautent en vague quand on marque (hauteur donnée par `jump(i)`, 0 … 1).
 */
export const ROOF_FANS = 26;
const SKINS = ['#3a2a22', '#5b3a25', '#8d5a3a', '#c98b5e', '#2a2030'];
const SHIRTS = ['#ff6b1a', '#29d3ff', '#ff2e88', '#ffd166', '#f4e9d8', '#7a5cff', '#2b2733'];

export interface Fan { x: number; tall: number; skin: string; shirt: string; cap: boolean; arms: boolean }

/** Les spectateurs d'un toit : toujours les mêmes pour un toit donné, répartis sur la largeur. */
export function roofFans(venueId: string): Fan[] {
  const rng = createRng(hashString(venueId + 'public'));
  const out: Fan[] = [];
  for (let i = 0; i < ROOF_FANS; i++) {
    const x = -12.5 + (25 * (i + 0.5)) / ROOF_FANS + rng.range(-0.35, 0.35);
    // Laisser le poteau du panier dégagé.
    if (Math.abs(x) < 1.1) continue;
    out.push({ x, tall: rng.range(1.6, 1.9), skin: rng.pick(SKINS), shirt: rng.pick(SHIRTS), cap: rng.chance(0.35), arms: rng.chance(0.5) });
  }
  return out;
}

const cache = new Map<string, Fan[]>();

export function drawRoofCrowd(g: CanvasRenderingContext2D, c: Camera, neon: string, venueId: string, jump: (i: number) => number): void {
  let fans = cache.get(venueId);
  if (!fans) {
    fans = roofFans(venueId);
    cache.set(venueId, fans);
  }
  const Y = -2.6;
  fans.forEach((f, i) => {
    const j = jump(i);
    // Les pieds sont cachés par le parapet (1,1 m) : on ne dessine que le haut du corps qui dépasse.
    const z0 = 0.95 + j * 0.45;
    const foot = project(c, f.x, Y, z0);
    const head = project(c, f.x, Y, z0 + f.tall * 0.5);
    const s = foot.s;
    const hw = s * 0.24;
    // Corps (seul le haut dépasse du parapet, le bas est caché par lui dans le décor).
    g.fillStyle = f.shirt;
    g.beginPath();
    g.moveTo(foot.x - hw, foot.y);
    g.lineTo(head.x - hw, head.y + s * 0.32);
    g.quadraticCurveTo(head.x, head.y + s * 0.18, head.x + hw, head.y + s * 0.32);
    g.lineTo(foot.x + hw, foot.y);
    g.closePath();
    g.fill();
    // Bras levés quand ils sautent.
    if (f.arms || j > 0.2) {
      g.strokeStyle = f.skin;
      g.lineWidth = Math.max(1.5, s * 0.08);
      g.lineCap = 'round';
      const up = 0.25 + j * 0.55;
      for (const sx of [-1, 1]) {
        g.beginPath();
        g.moveTo(head.x + sx * hw * 0.9, head.y + s * 0.38);
        g.lineTo(head.x + sx * hw * 1.6, head.y - s * up);
        g.stroke();
      }
    }
    // Tête.
    g.fillStyle = f.skin;
    g.beginPath();
    g.arc(head.x, head.y + s * 0.08, s * 0.14, 0, Math.PI * 2);
    g.fill();
    if (f.cap) {
      g.fillStyle = f.shirt === '#2b2733' ? '#ff6b1a' : '#14121a';
      g.fillRect(head.x - s * 0.15, head.y - s * 0.06, s * 0.3, s * 0.08);
    }
    // Liseré de néon sur le contour, comme les lumières du toit.
    g.strokeStyle = neon + '88';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(head.x + hw, head.y + s * 0.32);
    g.lineTo(foot.x + hw, foot.y);
    g.stroke();
  });
}
