import { COURT, TUNING } from '../match/constants';
import { CORDES, RANGS, etatFilet, maille } from './filet';
import type { EtatFilet } from './filet';
import type { MPlayer, TeamColors } from '../match/types';
import { INK, shade } from './backdrop';
import { plier, poseOf, trainee } from './pose';
import { project, type Camera } from './projection';

export interface PlayerVisual {
  colors: TeamColors;
  controlled: boolean;
  humanTeam: boolean;
  holder: boolean;
  /** L'autre équipe a le ballon. */
  defending?: boolean;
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

/** Trait cerné d'encre passant par les points donnés (membre articulé). */
function membre(g: CanvasRenderingContext2D, pts: readonly number[], w: number, outline: number, color: string): void {
  g.beginPath();
  g.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  g.strokeStyle = INK;
  g.lineWidth = w + outline * 2;
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = w;
  g.stroke();
}

/** Joueur articulé (genoux, coudes, mains), cerné d'encre, éclairé en contre-jour néon. */
export function drawPlayer(g: CanvasRenderingContext2D, c: Camera, p: MPlayer, v: PlayerVisual): void {
  const foot = project(c, p.pos.x, p.pos.y, 0);
  const s = foot.s;
  const look = p.def.look;
  const H = look.height * s * 0.92;
  const lift = p.z * s;
  const outline = Math.max(1, s * 0.035);
  const speed = Math.hypot(p.vel.x, p.vel.y);
  const back = Math.sin(p.facing) < -0.2;
  const side = Math.cos(p.facing) >= 0 ? 1 : -1;
  const pose = poseOf({
    action: p.action,
    speed,
    moveX: speed > 0.4 ? Math.max(-1, Math.min(1, (p.vel.x / speed) * 1.4)) : 0,
    z: p.z,
    side,
    holder: v.holder,
    defending: v.defending === true,
    phase: v.time * (6 + speed * 1.6) + p.idx,
    time: v.time + p.idx * 0.7,
  });
  const fx = foot.x;
  const ground = foot.y - lift;
  const fy = ground - pose.hop * H;
  const bodyW = H * 0.27;
  const hipY = fy - H * (0.46 - pose.crouch);
  const shoulderY = fy - H * (0.8 - pose.crouch);
  const sx0 = fx + pose.lean * H;
  const headR = H * 0.085;
  const headX = fx + pose.lean * H * 1.25;
  const headY = shoulderY - headR * 1.25 + pose.head * H;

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
  // Jambes : cuisse et tibia, genou placé par la posture ; chaussure pointée vers l'extérieur.
  const legW = bodyW * 0.3;
  const os = H * 0.222;
  const air = p.z > 0.05;
  for (const k of [-1, 1] as const) {
    const f = k === -1 ? pose.footL : pose.footR;
    const hx = fx + k * bodyW * 0.22;
    const tx = fx + f.dx * H;
    const ty = (air ? fy : ground) - f.dy * H - H * 0.03;
    const j = plier(hx, hipY, tx, ty, os, os, pose.lean !== 0 ? -Math.sign(pose.lean) : -k);
    membre(g, [hx, hipY, j.jx, j.jy, j.ex, j.ey], legW, outline, look.skin);
    // Chaussette et chaussure.
    g.strokeStyle = '#f4e9d8';
    g.lineWidth = legW;
    g.beginPath();
    g.moveTo(j.ex + (j.jx - j.ex) * 0.22, j.ey + (j.jy - j.ey) * 0.22);
    g.lineTo(j.ex, j.ey);
    g.stroke();
    g.fillStyle = look.shoes;
    g.strokeStyle = INK;
    g.lineWidth = outline;
    g.beginPath();
    g.ellipse(j.ex + k * legW * 0.25, j.ey + H * 0.012, legW * 1.05, legW * 0.5, air ? k * 0.5 : 0, 0, Math.PI * 2);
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
  g.lineTo(fx + bodyW * 0.56, hipY + H * 0.13);
  g.lineTo(fx + bodyW * 0.04, hipY + H * 0.13);
  g.lineTo(fx, hipY + H * 0.07);
  g.lineTo(fx - bodyW * 0.04, hipY + H * 0.13);
  g.lineTo(fx - bodyW * 0.56, hipY + H * 0.13);
  g.closePath();
  g.fill();
  g.stroke();
  // Bras : bras et avant-bras, coude placé par la posture, main ronde.
  const armW = legW * 0.8;
  const bras = H * 0.17;
  const drawArm = (k: -1 | 1): void => {
    const h = k === -1 ? pose.handL : pose.handR;
    const ax = sx0 + k * bodyW * 0.52;
    const ay = shoulderY + H * 0.035;
    const j = plier(ax, ay, ax + h.dx * H - k * bodyW * 0.1, ay + h.dy * H, bras, bras, h.dy < 0 ? k : -k);
    membre(g, [ax, ay, j.jx, j.jy, j.ex, j.ey], armW, outline, look.skin);
    g.fillStyle = look.skin;
    g.strokeStyle = INK;
    g.lineWidth = outline;
    g.beginPath();
    g.arc(j.ex, j.ey, armW * 0.62, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  };
  if (!back) {
    drawArm(-1);
    drawArm(1);
  }
  // Maillot : épaules larges, taille marquée, penché avec la course.
  g.fillStyle = v.colors.primary;
  g.strokeStyle = INK;
  g.lineWidth = outline;
  g.beginPath();
  g.moveTo(sx0 - bodyW * 0.6, shoulderY);
  g.lineTo(sx0 - bodyW * 0.22, shoulderY - H * 0.02);
  g.quadraticCurveTo(sx0, shoulderY + H * 0.035, sx0 + bodyW * 0.22, shoulderY - H * 0.02);
  g.lineTo(sx0 + bodyW * 0.6, shoulderY);
  g.lineTo(fx + bodyW * 0.46, hipY - H * 0.04);
  g.lineTo(fx - bodyW * 0.46, hipY - H * 0.04);
  g.closePath();
  g.fill();
  g.stroke();
  // Liseré de couleur sur les côtés.
  g.strokeStyle = v.colors.accent;
  g.lineWidth = Math.max(1, outline * 1.2);
  g.beginPath();
  g.moveTo(sx0 - bodyW * 0.5, shoulderY + H * 0.03);
  g.lineTo(fx - bodyW * 0.4, hipY - H * 0.06);
  g.stroke();
  // Contre-jour néon.
  g.strokeStyle = v.neon;
  g.globalAlpha = 0.7;
  g.lineWidth = Math.max(1, outline);
  g.beginPath();
  g.moveTo(sx0 + bodyW * 0.57, shoulderY + 1);
  g.lineTo(fx + bodyW * 0.45, hipY - H * 0.05);
  g.stroke();
  g.globalAlpha = 1;
  // Numéro.
  if (H > 26) {
    g.fillStyle = v.colors.accent;
    g.font = `${Math.round(H * (back ? 0.15 : 0.09))}px "Bebas Neue", Impact, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(p.def.number), (sx0 + fx) / 2, shoulderY + H * (back ? 0.15 : 0.1));
  }
  if (back) {
    drawArm(-1);
    drawArm(1);
  }
  // Cou.
  g.strokeStyle = look.skin;
  g.lineWidth = headR * 0.7;
  g.beginPath();
  g.moveTo(sx0, shoulderY);
  g.lineTo(headX, headY + headR * 0.6);
  g.stroke();
  // Tête et cheveux.
  g.fillStyle = look.skin;
  g.strokeStyle = INK;
  g.lineWidth = outline;
  g.beginPath();
  g.arc(headX, headY, headR, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  drawHair(g, headX, headY, headR, look.hair, look.hairColor, back, outline);
  if (look.headband) {
    g.fillStyle = v.colors.accent;
    g.fillRect(headX - headR, headY - headR * 0.45, headR * 2, headR * 0.32);
  }
  if (!back && headR > 4) {
    g.fillStyle = INK;
    g.fillRect(headX - headR * 0.4 + side * headR * 0.15, headY - headR * 0.05, Math.max(1, headR * 0.16), Math.max(1, headR * 0.22));
    g.fillRect(headX + headR * 0.25 + side * headR * 0.15, headY - headR * 0.05, Math.max(1, headR * 0.16), Math.max(1, headR * 0.22));
  }
  if (v.controlled) {
    g.fillStyle = v.humanTeam ? '#ff6b1a' : '#29d3ff';
    const ty = headY - headR * 2.6;
    g.beginPath();
    g.moveTo(headX - headR * 0.6, ty - headR * 0.6);
    g.lineTo(headX + headR * 0.6, ty - headR * 0.6);
    g.lineTo(headX, ty + headR * 0.2);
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

/** Traînée du ballon en vol : sillage qui s'affine, orangé (ou enflammé quand le tireur est en feu). */
export function drawBallTrail(g: CanvasRenderingContext2D, c: Camera, pts: readonly { x: number; y: number; z: number }[], kind: Parameters<typeof trainee>[0], feu: boolean): void {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < pts.length - 1; i++) {
    const t = trainee(kind, i, pts.length, feu);
    if (!t) break;
    const q = pts[i]!;
    const p = project(c, q.x, q.y, q.z);
    g.globalAlpha = t.alpha;
    g.fillStyle = feu ? '#ffb340' : '#ff8a3d';
    g.beginPath();
    g.arc(p.x, p.y, Math.max(2, 0.13 * p.s) * t.r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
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

function rimEllipse(c: Camera, flexion = 0): { x: number; y: number; rx: number; ry: number; s: number } {
  const z = COURT.rimHeight - flexion;
  const ctr = project(c, COURT.hoop.x, COURT.hoop.y, z);
  const near = project(c, COURT.hoop.x, COURT.hoop.y + COURT.rimRadius, z);
  const far = project(c, COURT.hoop.x, COURT.hoop.y - COURT.rimRadius, z);
  return { x: ctr.x, y: (near.y + far.y) / 2, rx: COURT.rimRadius * ctr.s, ry: Math.max(1.5, (near.y - far.y) / 2), s: ctr.s };
}

/** Filet tressé : mailles en losange, moitié arrière (derrière le ballon) ou avant. */
const REPOS_FILET: EtatFilet = etatFilet('aucune', 0);

function drawNet(g: CanvasRenderingContext2D, e: ReturnType<typeof rimEllipse>, etat: EtatFilet, temps: number, avant: boolean): void {
  const netH = 0.5 * e.s;
  const pt = (r: number, i: number) => {
    const m = maille(r, ((i % CORDES) + CORDES) % CORDES, etat, temps);
    const k = r / RANGS;
    return { x: e.x + m.x * e.rx, y: e.y + m.profondeur * e.ry * (1 - 0.45 * k) + m.y * netH, p: m.profondeur };
  };
  g.strokeStyle = avant ? 'rgba(246,244,250,0.92)' : 'rgba(200,198,210,0.6)';
  g.lineWidth = Math.max(1, e.s * (avant ? 0.016 : 0.012));
  g.lineCap = 'round';
  g.beginPath();
  for (let r = 0; r < RANGS; r++) {
    for (let i = 0; i < CORDES; i++) {
      const a = pt(r, i);
      const voisins = r % 2 ? [i, i + 1] : [i - 1, i];
      for (const j of voisins) {
        const b = pt(r + 1, j);
        if ((a.p + b.p >= 0) !== avant) continue;
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
      }
    }
  }
  g.stroke();
}

export function drawRimBack(g: CanvasRenderingContext2D, c: Camera, etat: EtatFilet = REPOS_FILET, temps = 0): void {
  const e = rimEllipse(c, etat.flexion);
  drawNet(g, e, etat, temps, false);
  g.strokeStyle = '#9a330a';
  g.lineWidth = Math.max(2.5, e.s * 0.06);
  g.beginPath();
  g.ellipse(e.x, e.y, e.rx, e.ry, 0, Math.PI, Math.PI * 2);
  g.stroke();
}

/** Arceau avant et filet tressé, qui s'étire et claque quand le ballon passe, plie sous un dunk. */
export function drawRimFront(g: CanvasRenderingContext2D, c: Camera, etat: EtatFilet = REPOS_FILET, temps = 0): void {
  const e = rimEllipse(c, etat.flexion);
  drawNet(g, e, etat, temps, true);
  g.strokeStyle = '#ff6b1a';
  g.lineWidth = Math.max(3, e.s * 0.07);
  g.beginPath();
  g.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, Math.PI);
  g.stroke();
  // Reflet sur le métal.
  g.strokeStyle = 'rgba(255,214,170,0.75)';
  g.lineWidth = Math.max(1, e.s * 0.02);
  g.beginPath();
  g.ellipse(e.x, e.y - e.s * 0.012, e.rx * 0.98, e.ry, 0, Math.PI * 0.15, Math.PI * 0.55);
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
