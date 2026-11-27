import { createRng, hashString, type Rng } from '../core/rng';
import type { Venue } from '../tour/crews';

/**
 * Décor procédural peint : ciel, silhouettes de la ville, éléments propres à
 * chaque toit. Sert de repli tant que l'illustration peinte n'est pas chargée.
 */
export const INK = '#14121a';

export function drawSky(g: CanvasRenderingContext2D, v: Venue, w: number, horizon: number): void {
  const grad = g.createLinearGradient(0, 0, 0, horizon);
  grad.addColorStop(0, v.sky[2]);
  grad.addColorStop(0.55, v.sky[1]);
  grad.addColorStop(1, v.sky[0]);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, horizon + 2);
}

function stars(g: CanvasRenderingContext2D, rng: Rng, w: number, h: number, n: number): void {
  g.fillStyle = 'rgba(244,233,216,0.8)';
  for (let i = 0; i < n; i++) {
    const r = rng.range(0.4, 1.4);
    g.globalAlpha = rng.range(0.2, 0.9);
    g.beginPath();
    g.arc(rng.range(0, w), rng.range(0, h), r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** Une rangée d'immeubles avec fenêtres allumées. */
function skyline(g: CanvasRenderingContext2D, rng: Rng, w: number, base: number, maxH: number, color: string, windows: string, density: number): void {
  let x = -20;
  while (x < w + 20) {
    const bw = rng.range(26, 80) * (w / 900 + 0.4);
    const bh = rng.range(maxH * 0.35, maxH);
    g.fillStyle = color;
    g.fillRect(x, base - bh, bw, bh + 2);
    if (rng.chance(0.25)) g.fillRect(x + bw * 0.4, base - bh - bh * 0.15, bw * 0.12, bh * 0.15);
    g.fillStyle = windows;
    const cols = Math.floor(bw / 9);
    const rows = Math.floor(bh / 12);
    for (let cx = 0; cx < cols; cx++) {
      for (let ry = 1; ry < rows; ry++) {
        if (rng.chance(density)) g.fillRect(x + 4 + cx * 9, base - bh + ry * 12, 4, 6);
      }
    }
    x += bw + rng.range(0, 10);
  }
}

function moon(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const halo = g.createRadialGradient(x, y, r * 0.5, x, y, r * 4);
  halo.addColorStop(0, color + '66');
  halo.addColorStop(1, color + '00');
  g.fillStyle = halo;
  g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function lanternString(g: CanvasRenderingContext2D, rng: Rng, x0: number, y0: number, x1: number, y1: number, sag: number, colors: string[]): void {
  g.strokeStyle = 'rgba(20,18,26,0.8)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag, x1, y1);
  g.stroke();
  const n = 9;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * ((y0 + y1) / 2 + sag) + t * t * y1;
    const c = rng.pick(colors);
    const glow = g.createRadialGradient(x, y + 6, 1, x, y + 6, 18);
    glow.addColorStop(0, c + 'aa');
    glow.addColorStop(1, c + '00');
    g.fillStyle = glow;
    g.fillRect(x - 18, y - 12, 36, 36);
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y + 6, 5, 7, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** Éléments caractéristiques de chaque toit, posés sur la ligne d'horizon. */
function props(g: CanvasRenderingContext2D, v: Venue, rng: Rng, w: number, horizon: number): void {
  const u = w / 1000;
  g.fillStyle = INK;
  switch (v.id) {
    case 'garage': {
      for (let i = 0; i < 3; i++) {
        const x = w * (0.06 + i * 0.1);
        g.fillStyle = ['#3a2a2a', '#2a2a3a', '#40302a'][i]!;
        g.beginPath();
        g.roundRect(x, horizon - 26 * u, 70 * u, 20 * u, 6 * u);
        g.roundRect(x + 14 * u, horizon - 40 * u, 40 * u, 16 * u, 6 * u);
        g.fill();
        g.fillStyle = '#ffb347';
        g.fillRect(x + 64 * u, horizon - 22 * u, 5 * u, 4 * u);
      }
      break;
    }
    case 'laverie': {
      g.fillStyle = '#3a2a2a';
      g.fillRect(w * 0.82, horizon - 120 * u, 34 * u, 120 * u);
      for (let k = 0; k < 2; k++) {
        const y = horizon - (110 - k * 40) * u;
        g.strokeStyle = 'rgba(20,18,26,0.7)';
        g.beginPath();
        g.moveTo(0, y);
        g.quadraticCurveTo(w / 2, y + 30 * u, w, y - 10 * u);
        g.stroke();
        for (let i = 0; i < 14; i++) {
          const x = (i + 0.5) * (w / 14) + rng.range(-10, 10);
          g.fillStyle = rng.pick(['#f4e9d8', '#29d3ff', '#ff2e88', '#ffd166', '#7a5cff']);
          g.fillRect(x, y + 12 * u - Math.abs(x - w / 2) * 0.02, 16 * u, rng.range(18, 30) * u);
        }
      }
      break;
    }
    case 'marche':
      lanternString(g, rng, 0, horizon - 150 * u, w, horizon - 170 * u, 60 * u, ['#ff2e88', '#ffd166', '#ff6b1a']);
      lanternString(g, rng, 0, horizon - 90 * u, w, horizon - 80 * u, 40 * u, ['#ffd166', '#ff6b1a', '#ff2e88']);
      break;
    case 'chateau': {
      const x = w * 0.78;
      const y = horizon - 70 * u;
      g.fillStyle = '#2a1f1a';
      for (const lx of [-40, -14, 14, 40]) g.fillRect(x + lx * u, y, 5 * u, 70 * u);
      g.beginPath();
      g.moveTo(x - 55 * u, y);
      g.lineTo(x + 55 * u, y);
      g.lineTo(x + 50 * u, y - 90 * u);
      g.lineTo(x - 50 * u, y - 90 * u);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(x - 56 * u, y - 90 * u);
      g.lineTo(x, y - 125 * u);
      g.lineTo(x + 56 * u, y - 90 * u);
      g.fill();
      g.strokeStyle = 'rgba(124,240,192,0.35)';
      g.lineWidth = 2 * u;
      for (let k = 1; k < 5; k++) {
        g.beginPath();
        g.moveTo(x - 52 * u, y - k * 18 * u);
        g.lineTo(x + 52 * u, y - k * 18 * u);
        g.stroke();
      }
      break;
    }
    case 'triage': {
      for (let i = 0; i < 9; i++) {
        g.fillStyle = i % 2 ? '#2a2030' : '#3a2a30';
        g.fillRect(i * 120 * u, horizon - 22 * u, 112 * u, 18 * u);
      }
      g.strokeStyle = 'rgba(20,18,26,0.9)';
      g.lineWidth = 2 * u;
      g.beginPath();
      g.moveTo(0, horizon - 70 * u);
      g.lineTo(w, horizon - 76 * u);
      g.stroke();
      for (const sx of [0.15, 0.55, 0.9]) {
        g.fillStyle = INK;
        g.fillRect(w * sx, horizon - 80 * u, 4 * u, 60 * u);
        g.fillStyle = '#ff4d3d';
        g.beginPath();
        g.arc(w * sx + 2 * u, horizon - 82 * u, 5 * u, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
    case 'port': {
      for (const [cx, hgt] of [[0.12, 220], [0.86, 260]] as const) {
        const x = w * cx;
        g.fillStyle = '#16203a';
        g.fillRect(x - 6 * u, horizon - hgt * u, 12 * u, hgt * u);
        g.fillRect(x - 90 * u, horizon - hgt * u, 180 * u, 10 * u);
        g.strokeStyle = '#16203a';
        g.lineWidth = 2 * u;
        g.beginPath();
        g.moveTo(x, horizon - (hgt + 40) * u);
        g.lineTo(x - 90 * u, horizon - hgt * u);
        g.moveTo(x, horizon - (hgt + 40) * u);
        g.lineTo(x + 90 * u, horizon - hgt * u);
        g.stroke();
        g.fillStyle = '#ff3b3b';
        g.beginPath();
        g.arc(x, horizon - (hgt + 42) * u, 4 * u, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 12; i++) {
        g.fillStyle = rng.pick(['#2f6bff', '#f2a541', '#c23b3b', '#3a8a6a']);
        g.globalAlpha = 0.55;
        g.fillRect(i * 90 * u, horizon - 30 * u, 84 * u, 26 * u);
      }
      g.globalAlpha = 1;
      break;
    }
    case 'radio': {
      const x = w * 0.74;
      g.strokeStyle = '#2a1a3a';
      g.lineWidth = 3 * u;
      g.beginPath();
      g.moveTo(x - 40 * u, horizon);
      g.lineTo(x, horizon - 330 * u);
      g.lineTo(x + 40 * u, horizon);
      for (let k = 1; k < 10; k++) {
        const yy = horizon - k * 33 * u;
        const half = 40 * u * (1 - k / 10);
        g.moveTo(x - half, yy);
        g.lineTo(x + half, yy - 33 * u);
      }
      g.stroke();
      break;
    }
    case 'sommet': {
      g.fillStyle = 'rgba(244,233,216,0.08)';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.ellipse(rng.range(0, w), horizon - rng.range(0, 40) * u, rng.range(120, 260) * u, rng.range(14, 30) * u, 0, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
  }
}

/** Dessine tout le décor de fond jusqu'à la ligne d'horizon (parapet du toit). */
export function drawBackdrop(g: CanvasRenderingContext2D, v: Venue, w: number, horizon: number): void {
  const rng = createRng(hashString(v.id));
  drawSky(g, v, w, horizon);
  stars(g, rng, w, horizon * 0.7, v.id === 'garage' ? 10 : 120);
  if (v.id === 'garage') {
    const sun = g.createRadialGradient(w * 0.3, horizon * 0.9, 10, w * 0.3, horizon * 0.9, horizon * 0.8);
    sun.addColorStop(0, 'rgba(255,214,140,0.95)');
    sun.addColorStop(0.15, 'rgba(255,154,60,0.6)');
    sun.addColorStop(1, 'rgba(255,154,60,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, horizon);
  } else if (v.id === 'chateau' || v.id === 'laverie' || v.id === 'sommet') {
    moon(g, w * 0.2, horizon * 0.25, Math.max(10, w * 0.022), '#f4e9d8');
  }
  const far = horizon * (v.id === 'sommet' ? 0.92 : 0.82);
  skyline(g, rng, w, horizon, horizon * 0.62, shade(v.sky[1], -0.35), 'rgba(255,214,150,0.25)', 0.25);
  if (v.id === 'sommet') {
    g.fillStyle = 'rgba(200,200,255,0.12)';
    g.fillRect(0, far, w, horizon - far);
  }
  skyline(g, rng, w, horizon, horizon * 0.4, shade(v.sky[2], -0.3), 'rgba(255,200,120,0.55)', 0.18);
  props(g, v, rng, w, horizon);
  const haze = g.createLinearGradient(0, horizon - 60, 0, horizon);
  haze.addColorStop(0, v.neon + '00');
  haze.addColorStop(1, v.neon + '40');
  g.fillStyle = haze;
  g.fillRect(0, horizon - 60, w, 60);
}

/** Assombrit (k < 0) ou éclaircit (k > 0) une couleur hexadécimale. */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number): number => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  const r = f((n >> 16) & 255);
  const gg = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (gg << 8) | b).toString(16).slice(1)}`;
}
