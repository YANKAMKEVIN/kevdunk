import { COURT, TUNING } from '../match/constants';
import type { MPlayer, TeamColors } from '../match/types';
import { INK, shade } from './backdrop';
import { project, type Camera } from './projection';

export interface PlayerVisual {
  colors: TeamColors;
  controlled: boolean;
  humanTeam: boolean;
  holder: boolean;
  time: number;
  neon: string;
}

export function drawShadow(g: CanvasRenderingContext2D, c: Camera, x: number, y: number, z: number, radius: number): void {
  const p = project(c, x, y, 0);
  const a = Math.max(0.12, 0.45 - z * 0.12);
  g.fillStyle = `rgba(0,0,0,${a})`;
  g.beginPath();
  g.ellipse(p.x, p.y, radius * p.s * (1 - Math.min(z, 2) * 0.12), radius * p.s * 0.32, 0, 0, Math.PI * 2);
  g.fill();
}

/** Joueur stylisé, cerné d'encre, éclairé en contre-jour néon. */
export function drawPlayer(g: CanvasRenderingContext2D, c: Camera, p: MPlayer, v: PlayerVisual): void {
  const foot = project(c, p.pos.x, p.pos.y, 0);
  const s = foot.s;
  const look = p.def.look;
  const H = look.height * s * 0.92;
  const lift = p.z * s;
  const fx = foot.x;
  const fy = foot.y - lift;
  const outline = Math.max(1, s * 0.035);
  const speed = Math.hypot(p.vel.x, p.vel.y);
  const phase = v.time * (6 + speed * 1.6) + p.idx;
  const swing = p.z > 0.05 ? 0.4 : Math.sin(phase) * Math.min(1, speed / 3);
  const back = Math.sin(p.facing) < -0.2;
  const side = Math.cos(p.facing) >= 0 ? 1 : -1;
  const bodyW = H * 0.27;
  const hipY = fy - H * 0.46;
  const shoulderY = fy - H * 0.8;
  const headR = H * 0.085;
  const headY = shoulderY - headR * 1.25;

  // Repère du joueur contrôlé.
  if (v.controlled) {
    g.strokeStyle = v.humanTeam ? '#ff6b1a' : '#29d3ff';
    g.lineWidth = Math.max(2, s * 0.07);
    g.beginPath();
    g.ellipse(foot.x, foot.y, s * 0.55, s * 0.18, 0, 0, Math.PI * 2);
    g.stroke();
  }
  if (p.fireT > 0) {
    const glow = g.createRadialGradient(fx, fy - H * 0.5, H * 0.1, fx, fy - H * 0.5, H * 0.8);
    glow.addColorStop(0, 'rgba(255,107,26,0.45)');
    glow.addColorStop(1, 'rgba(255,107,26,0)');
    g.fillStyle = glow;
    g.fillRect(fx - H, fy - H * 1.3, H * 2, H * 1.6);
  }
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // Jambes.
  const legW = bodyW * 0.32;
  for (const k of [-1, 1]) {
    const off = k * bodyW * 0.22;
    const kick = k * swing * H * 0.08;
    g.strokeStyle = INK;
    g.lineWidth = legW + outline * 2;
    g.beginPath();
    g.moveTo(fx + off, hipY);
    g.lineTo(fx + off + kick, fy - H * 0.03);
    g.stroke();
    g.strokeStyle = look.skin;
    g.lineWidth = legW;
    g.stroke();
    g.fillStyle = look.shoes;
    g.strokeStyle = INK;
    g.lineWidth = outline;
    g.beginPath();
    g.ellipse(fx + off + kick, fy - H * 0.02, legW * 0.9, legW * 0.45, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  // Short.
  g.fillStyle = v.colors.secondary;
  g.strokeStyle = INK;
  g.lineWidth = outline;
  g.beginPath();
  g.moveTo(fx - bodyW * 0.48, hipY - H * 0.06);
  g.lineTo(fx + bodyW * 0.48, hipY - H * 0.06);
  g.lineTo(fx + bodyW * 0.52, hipY + H * 0.14);
  g.lineTo(fx - bodyW * 0.52, hipY + H * 0.14);
  g.closePath();
  g.fill();
  g.stroke();
  // Bras (derrière ou devant selon le geste).
  const armsUp = p.action === 'windup' || p.action === 'dunk' || p.action === 'jump' || p.action === 'celebrate';
  const drawArm = (k: number): void => {
    const sx = fx + k * bodyW * 0.5;
    const sy = shoulderY + H * 0.03;
    let hx = sx + k * H * 0.05;
    let hy = sy + H * 0.3 + (k * swing * H * 0.04);
    if (armsUp) {
      hx = sx + k * H * 0.04;
      hy = sy - H * 0.32;
    } else if (p.action === 'steal' && k === side) {
      hx = sx + k * H * 0.3;
      hy = sy + H * 0.08;
    } else if (v.holder && k === side) {
      hx = sx + k * H * 0.14;
      hy = sy + H * 0.36;
    } else if (p.action === 'sulk') {
      hy = sy + H * 0.34;
      hx = sx;
    }
    g.strokeStyle = INK;
    g.lineWidth = legW * 0.85 + outline * 2;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(hx, hy);
    g.stroke();
    g.strokeStyle = look.skin;
    g.lineWidth = legW * 0.85;
    g.stroke();
  };
  if (!back) {
    drawArm(-1);
    drawArm(1);
  }
  // Maillot.
  g.fillStyle = v.colors.primary;
  g.strokeStyle = INK;
  g.lineWidth = outline;
  g.beginPath();
  g.moveTo(fx - bodyW * 0.55, shoulderY);
  g.lineTo(fx + bodyW * 0.55, shoulderY);
  g.lineTo(fx + bodyW * 0.46, hipY - H * 0.04);
  g.lineTo(fx - bodyW * 0.46, hipY - H * 0.04);
  g.closePath();
  g.fill();
  g.stroke();
  g.strokeStyle = v.colors.accent;
  g.lineWidth = Math.max(1, outline * 1.2);
  g.beginPath();
  g.moveTo(fx - bodyW * 0.52, shoulderY + H * 0.02);
  g.lineTo(fx + bodyW * 0.52, shoulderY + H * 0.02);
  g.stroke();
  // Contre-jour néon.
  g.strokeStyle = v.neon;
  g.globalAlpha = 0.7;
  g.lineWidth = Math.max(1, outline);
  g.beginPath();
  g.moveTo(fx + bodyW * 0.53, shoulderY + 1);
  g.lineTo(fx + bodyW * 0.45, hipY - H * 0.05);
  g.stroke();
  g.globalAlpha = 1;
  // Numéro.
  if (H > 26) {
    g.fillStyle = v.colors.accent;
    g.font = `${Math.round(H * (back ? 0.15 : 0.09))}px "Bebas Neue", Impact, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(p.def.number), fx, shoulderY + H * (back ? 0.15 : 0.1));
  }
  if (back) {
    drawArm(-1);
    drawArm(1);
  }
  // Tête et cheveux.
  g.fillStyle = look.skin;
  g.strokeStyle = INK;
  g.lineWidth = outline;
  g.beginPath();
  g.arc(fx, headY, headR, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  drawHair(g, fx, headY, headR, look.hair, look.hairColor, back, outline);
  if (look.headband) {
    g.fillStyle = v.colors.accent;
    g.fillRect(fx - headR, headY - headR * 0.45, headR * 2, headR * 0.32);
  }
  if (!back && headR > 4) {
    g.fillStyle = INK;
    g.fillRect(fx - headR * 0.4 + side * headR * 0.15, headY - headR * 0.05, Math.max(1, headR * 0.16), Math.max(1, headR * 0.22));
    g.fillRect(fx + headR * 0.25 + side * headR * 0.15, headY - headR * 0.05, Math.max(1, headR * 0.16), Math.max(1, headR * 0.22));
  }
  if (v.controlled) {
    g.fillStyle = v.humanTeam ? '#ff6b1a' : '#29d3ff';
    const ty = headY - headR * 2.6;
    g.beginPath();
    g.moveTo(fx - headR * 0.6, ty - headR * 0.6);
    g.lineTo(fx + headR * 0.6, ty - headR * 0.6);
    g.lineTo(fx, ty + headR * 0.2);
    g.closePath();
    g.fill();
  }
}

function drawHair(g: CanvasRenderingContext2D, x: number, y: number, r: number, style: string, color: string, back: boolean, outline: number): void {
  g.fillStyle = color;
  g.strokeStyle = INK;
  g.lineWidth = outline;
  g.beginPath();
  switch (style) {
    case 'chauve':
      return;
    case 'ras':
      g.arc(x, y - r * 0.15, r * 1.02, Math.PI * 1.05, Math.PI * 1.95);
      break;
    case 'afro':
      g.arc(x, y - r * 0.45, r * 1.45, 0, Math.PI * 2);
      break;
    case 'boucles':
      for (let i = 0; i < 6; i++) g.arc(x + Math.cos(Math.PI + (i * Math.PI) / 5) * r * 0.85, y - r * 0.3 + Math.sin(Math.PI + (i * Math.PI) / 5) * r * 0.7, r * 0.42, 0, Math.PI * 2);
      break;
    case 'crete':
      g.moveTo(x - r * 0.25, y - r * 0.6);
      g.lineTo(x, y - r * 1.8);
      g.lineTo(x + r * 0.25, y - r * 0.6);
      break;
    case 'chignon':
      g.arc(x, y - r * 0.2, r * 1.03, Math.PI * 1.0, Math.PI * 2.0);
      g.moveTo(x + r * 0.5, y - r * 1.25);
      g.arc(x, y - r * 1.25, r * 0.5, 0, Math.PI * 2);
      break;
    case 'queue':
      g.arc(x, y - r * 0.2, r * 1.03, Math.PI * 1.0, Math.PI * 2.0);
      if (back) g.rect(x - r * 0.18, y - r * 0.2, r * 0.36, r * 1.5);
      break;
    case 'tresses':
      g.arc(x, y - r * 0.2, r * 1.05, Math.PI * 0.95, Math.PI * 2.05);
      for (const k of [-0.8, -0.3, 0.3, 0.8]) g.rect(x + k * r - r * 0.1, y - r * 0.1, r * 0.2, r * 1.3);
      break;
  }
  g.fill();
  g.stroke();
}

/** Ballon orange avec coutures. */
export function drawBall(g: CanvasRenderingContext2D, c: Camera, x: number, y: number, z: number, spin: number): void {
  const p = project(c, x, y, z);
  const r = Math.max(3.5, 0.13 * p.s);
  g.fillStyle = '#ff6b1a';
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, r * 0.18);
  g.beginPath();
  g.arc(p.x, p.y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.lineWidth = Math.max(0.8, r * 0.12);
  g.beginPath();
  g.moveTo(p.x - r, p.y);
  g.lineTo(p.x + r, p.y);
  g.moveTo(p.x + Math.cos(spin) * r * 0.3, p.y - r);
  g.quadraticCurveTo(p.x + Math.cos(spin) * r, p.y, p.x + Math.cos(spin) * r * 0.3, p.y + r);
  g.stroke();
  g.fillStyle = 'rgba(255,240,220,0.5)';
  g.beginPath();
  g.arc(p.x - r * 0.35, p.y - r * 0.35, r * 0.28, 0, Math.PI * 2);
  g.fill();
}

/** Planche : derrière le joueur le plus au fond. */
export function drawBackboard(g: CanvasRenderingContext2D, c: Camera, accent: string): void {
  const y = 0.9;
  const corners = [project(c, -0.9, y, 2.9), project(c, 0.9, y, 2.9), project(c, 0.9, y, 3.95), project(c, -0.9, y, 3.95)];
  g.fillStyle = 'rgba(230,240,255,0.22)';
  g.strokeStyle = '#f4e9d8';
  g.lineWidth = Math.max(2, corners[0]!.s * 0.05);
  g.beginPath();
  corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
  g.fill();
  g.stroke();
  const sq = [project(c, -0.3, y, 3.05), project(c, 0.3, y, 3.05), project(c, 0.3, y, 3.5), project(c, -0.3, y, 3.5)];
  g.strokeStyle = accent;
  g.beginPath();
  sq.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
  g.stroke();
}

function rimEllipse(c: Camera): { x: number; y: number; rx: number; ry: number; s: number } {
  const ctr = project(c, COURT.hoop.x, COURT.hoop.y, COURT.rimHeight);
  const near = project(c, COURT.hoop.x, COURT.hoop.y + COURT.rimRadius, COURT.rimHeight);
  const far = project(c, COURT.hoop.x, COURT.hoop.y - COURT.rimRadius, COURT.rimHeight);
  return { x: ctr.x, y: (near.y + far.y) / 2, rx: COURT.rimRadius * ctr.s, ry: Math.max(1.5, (near.y - far.y) / 2), s: ctr.s };
}

export function drawRimBack(g: CanvasRenderingContext2D, c: Camera): void {
  const e = rimEllipse(c);
  g.strokeStyle = '#c2410c';
  g.lineWidth = Math.max(2, e.s * 0.045);
  g.beginPath();
  g.ellipse(e.x, e.y, e.rx, e.ry, 0, Math.PI, Math.PI * 2);
  g.stroke();
}

/** Arceau avant et filet en chaînes, qui ondule quand la balle passe. */
export function drawRimFront(g: CanvasRenderingContext2D, c: Camera, wobble: number, time: number): void {
  const e = rimEllipse(c);
  const netH = 0.42 * e.s;
  g.strokeStyle = 'rgba(220,220,230,0.85)';
  g.lineWidth = Math.max(1, e.s * 0.012);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const sway = Math.sin(time * 18 + i) * wobble * e.rx * 0.25;
    const x0 = e.x + Math.cos(a) * e.rx;
    const y0 = e.y + Math.sin(a) * e.ry;
    const x1 = e.x + Math.cos(a) * e.rx * 0.55 + sway;
    const y1 = e.y + netH * (1 - wobble * 0.25) + Math.sin(a) * e.ry * 0.5;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
  g.strokeStyle = '#ff6b1a';
  g.lineWidth = Math.max(2, e.s * 0.05);
  g.beginPath();
  g.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, Math.PI);
  g.stroke();
}

/** Jauge de tir au-dessus du tireur : zone parfaite en surbrillance. */
export function drawMeter(g: CanvasRenderingContext2D, c: Camera, p: MPlayer, assist: boolean): void {
  if (p.meter < 0) return;
  const head = project(c, p.pos.x, p.pos.y, p.z + p.def.look.height + 0.5);
  const h = Math.max(46, head.s * 1.1);
  const w = Math.max(8, h * 0.16);
  const x = head.x + head.s * 0.55;
  const y = head.y - h * 0.4;
  g.fillStyle = 'rgba(20,18,26,0.85)';
  g.strokeStyle = '#f4e9d8';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x, y, w, h, w / 2);
  g.fill();
  g.stroke();
  const win = TUNING.perfectWindow * (assist ? 1.5 : 1);
  const z0 = y + h * (1 - (TUNING.meterSweet + win));
  g.fillStyle = 'rgba(41,211,255,0.55)';
  g.fillRect(x + 1, z0, w - 2, h * win * 2);
  // Bords de la zone parfaite en traits clairs : la zone se lit aussi sans les couleurs.
  g.fillStyle = '#f4e9d8';
  g.fillRect(x - 3, z0 - 1, w + 6, 2);
  g.fillRect(x - 3, z0 + h * win * 2 - 1, w + 6, 2);
  const fill = h * p.meter;
  const near = Math.abs(p.meter - TUNING.meterSweet) <= win;
  g.fillStyle = near ? '#29d3ff' : shade('#ff6b1a', p.meter > TUNING.meterSweet + win ? -0.3 : 0);
  g.fillRect(x + 2, y + h - fill, w - 4, fill);
}
