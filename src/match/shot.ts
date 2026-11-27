import { clamp } from '../core/vec';
import { COURT, TUNING, distToHoop, shotValue } from './constants';
import type { MPlayer, ShotFlight, ShotKind } from './types';

/** Choix du geste selon la distance au panier et les qualités du joueur. */
export function shotKindFor(p: MPlayer): ShotKind {
  const d = distToHoop(p.pos.x, p.pos.y);
  if (d <= TUNING.dunkRange && p.def.ratings.dunk >= 4) return 'dunk';
  if (d <= TUNING.layupRange) return 'layup';
  return shotValue(p.pos.x, p.pos.y) === 2 ? 'long' : 'jumper';
}

/** Le geste se déclenche-t-il sans jauge (dunk) ? */
export const isAutoShot = (kind: ShotKind): boolean => kind === 'dunk';

/**
 * Gêne défensive (0 – 1) : distance du défenseur le plus proche,
 * bonus s'il est placé entre le tireur et le panier, et s'il saute.
 */
export function contestLevel(shooter: MPlayer, defenders: readonly MPlayer[]): number {
  let best = 0;
  const hx = COURT.hoop.x - shooter.pos.x;
  const hy = COURT.hoop.y - shooter.pos.y;
  const hl = Math.hypot(hx, hy) || 1;
  for (const d of defenders) {
    if (d.action === 'stunned') continue;
    const dx = d.pos.x - shooter.pos.x;
    const dy = d.pos.y - shooter.pos.y;
    const dd = Math.hypot(dx, dy);
    if (dd > 2.2) continue;
    const front = (dx * hx + dy * hy) / (dd * hl || 1);
    const facing = front > 0.25 ? 1 : 0.45;
    const jump = d.z > 0.25 ? 1.3 : 1;
    const heightEdge = 1 + (d.def.look.height - shooter.def.look.height) * 0.6;
    const c = clamp((2.2 - dd) / 1.6, 0, 1) * facing * jump * heightEdge;
    if (c > best) best = c;
  }
  return clamp(best, 0, 1);
}

/** Écart de la relâche au point idéal, et relâche parfaite ou non. */
export function timingQuality(meter: number, assist: boolean): { perfect: boolean; error: number } {
  const win = TUNING.perfectWindow * (assist ? 1.5 : 1);
  const error = Math.abs(meter - TUNING.meterSweet);
  return { perfect: error <= win, error: Math.max(0, error - win) };
}

export interface ShotContext {
  kind: ShotKind;
  dist: number;
  meter: number;
  contest: number;
  onFire: boolean;
  assist: boolean;
  fatigue: number;
}

/** Probabilité de réussite d'un tir. Pure : testée directement. */
export function makeProbability(p: MPlayer, ctx: ShotContext): { prob: number; perfect: boolean } {
  const r = p.def.ratings;
  let prob: number;
  let perfect = false;
  switch (ctx.kind) {
    case 'dunk':
      prob = 0.86 + r.dunk * 0.012 - ctx.contest * (0.42 - r.dunk * 0.025);
      break;
    case 'layup':
      prob = 0.6 + r.shot * 0.022 - ctx.contest * 0.3;
      break;
    case 'jumper':
      prob = 0.64 - (ctx.dist - TUNING.layupRange) * 0.035 + (r.shot - 5) * 0.035 - ctx.contest * 0.32;
      break;
    case 'long':
      prob = 0.47 - (ctx.dist - COURT.arcRadius) * 0.08 + (r.long - 5) * 0.04 - ctx.contest * 0.34;
      break;
  }
  if (ctx.kind !== 'dunk') {
    const t = timingQuality(ctx.meter, ctx.assist);
    perfect = t.perfect;
    if (perfect) prob += ctx.kind === 'long' ? 0.24 : 0.2;
    else prob -= t.error * 1.25;
  }
  if (ctx.onFire) prob += 0.16;
  prob -= ctx.fatigue * 0.06;
  return { prob: clamp(prob, 0.02, 0.97), perfect };
}

/** Trajectoire du ballon : départ de la main, arrivée sur (ou à côté de) l'arceau. */
export function buildFlight(
  p: MPlayer,
  kind: ShotKind,
  make: boolean,
  perfect: boolean,
  prob: number,
  illegal: boolean,
  missSide: number,
): ShotFlight {
  const d = distToHoop(p.pos.x, p.pos.y);
  const releaseZ = p.def.look.height + 0.35 + p.z;
  const ex = COURT.hoop.x + (make ? 0 : missSide * (COURT.rimRadius + 0.08));
  const ey = COURT.hoop.y + (make ? 0 : 0.12);
  const dunkish = kind === 'dunk';
  return {
    shooter: p.idx,
    kind,
    value: shotValue(p.pos.x, p.pos.y),
    make,
    perfect,
    prob,
    illegal,
    start: { x: p.pos.x, y: p.pos.y, z: releaseZ },
    end: { x: ex, y: ey, z: COURT.rimHeight + (dunkish ? 0.15 : 0) },
    arc: dunkish ? 0.2 : kind === 'layup' ? 0.7 : 1.1 + d * 0.16,
    t: 0,
    dur: dunkish ? 0.18 : kind === 'layup' ? 0.5 : 0.62 + d * 0.055,
  };
}

/** Position du ballon le long de la trajectoire à l'instant t. */
export function flightPos(f: ShotFlight, t: number): { x: number; y: number; z: number } {
  const u = clamp(t / f.dur, 0, 1);
  return {
    x: f.start.x + (f.end.x - f.start.x) * u,
    y: f.start.y + (f.end.y - f.start.y) * u,
    z: f.start.z + (f.end.z - f.start.z) * u + f.arc * 4 * u * (1 - u),
  };
}

/** Écart de relâche typique de l'IA selon son niveau (1 – 10). */
export function aiReleaseSpread(level: number): number {
  return clamp(0.15 - level * 0.011, 0.035, 0.15);
}
