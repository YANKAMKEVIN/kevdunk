import type { Rng } from '../core/rng';
import { clamp, dist, distToSegment, norm } from '../core/vec';
import { COURT, TUNING, distToHoop, isBeyondArc, shotValue } from './constants';
import { contestLevel, makeProbability, shotKindFor } from './shot';
import { teamPlayers } from './setup';
import type { Brain, MPlayer, MatchState, Side } from './types';

/** Ce qu'un joueur veut faire à cet instant (IA ou humain). */
export interface Intent {
  mx: number;
  my: number;
  turbo: boolean;
  shootHeld: boolean;
  pass: number;
  steal: boolean;
  jump: boolean;
}

export const idleIntent = (): Intent => ({ mx: 0, my: 0, turbo: false, shootHeld: false, pass: -1, steal: false, jump: false });

/** Emplacements de soutien en attaque (ailes, corners, poste bas, haut). */
const SPOTS = [
  { x: -4.9, y: 6.6 },
  { x: 4.9, y: 6.6 },
  { x: -6.4, y: 1.9 },
  { x: 6.4, y: 1.9 },
  { x: -2.3, y: 2.6 },
  { x: 2.3, y: 2.6 },
  { x: 0, y: 8.6 },
];

const opp = (s: MatchState, p: MPlayer): MPlayer[] => teamPlayers(s, (1 - p.team) as Side);

function nearestDefDist(s: MatchState, p: MPlayer): number {
  let m = 99;
  for (const o of opp(s, p)) m = Math.min(m, dist(o.pos, p.pos));
  return m;
}

/** Espérance de points d'un tir depuis la position actuelle. */
export function shotQuality(s: MatchState, p: MPlayer): number {
  const kind = shotKindFor(p);
  const { prob } = makeProbability(p, {
    kind,
    dist: distToHoop(p.pos.x, p.pos.y),
    meter: TUNING.meterSweet + 0.05,
    contest: contestLevel(p, opp(s, p)),
    onFire: p.fireT > 0,
    assist: false,
    fatigue: 1 - p.turbo,
  });
  return prob * shotValue(p.pos.x, p.pos.y);
}

function moveTo(p: MPlayer, t: { x: number; y: number }, intent: Intent, slow = 0.25): void {
  const dx = t.x - p.pos.x;
  const dy = t.y - p.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < slow) return;
  const n = norm(dx, dy);
  const k = clamp(d / 0.9, 0.25, 1);
  intent.mx = n.x * k;
  intent.my = n.y * k;
}

/** Décision de l'IA pour un joueur (réactions espacées selon le niveau). */
export function aiIntent(s: MatchState, p: MPlayer, dt: number, rng: Rng): Intent {
  const b = s.brains[p.idx] as Brain;
  const level = s.cfg.teams[p.team].ai;
  const intent = idleIntent();
  b.decideT -= dt;
  const decide = b.decideT <= 0;
  if (decide) b.decideT = rng.range(0.1, 0.32) * (1.25 - level * 0.05);

  if (s.phase !== 'live') {
    moveTo(p, b.target, intent);
    return intent;
  }
  const ball = s.ball;
  const st = ball.state;
  if (st.kind === 'loose') {
    // Rebond : on file vers le point de chute probable.
    const land = { x: ball.pos.x + st.vel.x * 0.35, y: ball.pos.y + st.vel.y * 0.35 };
    moveTo(p, land, intent, 0.05);
    intent.turbo = p.turbo > 0.3;
    if (dist(p.pos, ball.pos) < 1.2 && ball.z > 1.6 && ball.z < 3.4 && st.vz < 0) intent.jump = true;
    return intent;
  }
  if (st.kind === 'shot') {
    const shooter = s.players[st.flight.shooter] as MPlayer;
    const crash = { x: COURT.hoop.x + (p.pos.x - COURT.hoop.x) * 0.35, y: COURT.hoop.y + 1.3 + (p.pos.y - COURT.hoop.y) * 0.2 };
    if (p.team !== shooter.team || p.idx % 3 !== 0) moveTo(p, crash, intent, 0.2);
    return intent;
  }
  if (p.team === s.possession) offense(s, p, b, intent, decide, rng, level);
  else defense(s, p, b, intent, decide, rng, level);
  return intent;
}

function offense(s: MatchState, p: MPlayer, b: Brain, intent: Intent, decide: boolean, rng: Rng, level: number): void {
  const st = s.ball.state;
  const hasBall = st.kind === 'held' && st.holder === p.idx;
  if (!hasBall) {
    if (st.kind === 'pass' && st.to === p.idx) {
      moveTo(p, st.end, intent, 0.05);
      return;
    }
    // Sans ballon : prendre un emplacement libre, couper parfois vers le cercle.
    b.cutT -= TUNING.dt;
    if (decide && (b.spot < 0 || rng.chance(0.04))) b.spot = pickSpot(s, p, rng);
    let target = SPOTS[b.spot] ?? SPOTS[0]!;
    if (b.cutT > 0) target = { x: COURT.hoop.x + Math.sign(p.pos.x || 1) * 0.9, y: COURT.hoop.y + 1.2 };
    else if (decide && !s.needsClear && nearestDefDist(s, p) > 1.8 && rng.chance(0.06 + level * 0.006)) b.cutT = 1.4;
    moveTo(p, target, intent, 0.35);
    intent.turbo = b.cutT > 0 && p.turbo > 0.4;
    return;
  }
  // Porteur.
  if (p.action === 'windup') {
    intent.shootHeld = p.meter < b.releaseAt;
    return;
  }
  b.holdT += TUNING.dt;
  if (s.needsClear) {
    const d = norm(p.pos.x - COURT.hoop.x, p.pos.y - COURT.hoop.y);
    moveTo(p, { x: COURT.hoop.x + d.x * (COURT.arcRadius + 1), y: COURT.hoop.y + Math.max(d.y, 0.5) * (COURT.arcRadius + 1) }, intent, 0.05);
    intent.turbo = p.turbo > 0.5;
    if (decide && isBeyondArc(p.pos.x, p.pos.y)) b.holdT = 0;
    return;
  }
  if (!decide) {
    moveTo(p, b.target, intent, 0.1);
    intent.turbo = b.turbo;
    return;
  }
  const q = shotQuality(s, p);
  const dHoop = distToHoop(p.pos.x, p.pos.y);
  const urgent = s.shotClock < 2.2;
  const greedy = 0.5 - level * 0.012;
  if (urgent || (dHoop < TUNING.dunkRange && rng.chance(0.85)) || (q > greedy + 0.08 && b.holdT > 0.45 && rng.chance(0.55)) || (q > greedy && b.holdT > 2.4)) {
    intent.shootHeld = true;
    b.holdT = 0;
    return;
  }
  // Passe vers un coéquipier mieux placé.
  if (b.holdT > 0.5) {
    let best: MPlayer | null = null;
    let bestQ = q + 0.12;
    for (const m of teamPlayers(s, p.team)) {
      if (m.idx === p.idx) continue;
      const lane = Math.min(...opp(s, p).map((o) => distToSegment(o.pos, p.pos, m.pos)));
      if (lane < 0.9) continue;
      const mq = shotQuality(s, m) + (dist(m.pos, p.pos) > 9 ? -0.2 : 0);
      if (mq > bestQ) {
        bestQ = mq;
        best = m;
      }
    }
    if (best && rng.chance(0.45 + level * 0.03)) {
      intent.pass = best.idx;
      b.holdT = 0;
      return;
    }
  }
  // Pénétration : vers le cercle en contournant le défenseur le plus proche.
  const blocker = opp(s, p).reduce((a, o) => (dist(o.pos, p.pos) < dist(a.pos, p.pos) ? o : a));
  const toHoop = norm(COURT.hoop.x - p.pos.x, COURT.hoop.y - p.pos.y);
  const side = Math.sign((blocker.pos.x - p.pos.x) * toHoop.y - (blocker.pos.y - p.pos.y) * toHoop.x) || 1;
  const close = dist(blocker.pos, p.pos) < 1.5;
  const drive = rng.chance(0.35 + p.def.ratings.handle * 0.04);
  b.target = close
    ? { x: p.pos.x + (toHoop.x - toHoop.y * side * 1.6) * 2, y: p.pos.y + (toHoop.y + toHoop.x * side * 1.6) * 2 }
    : drive
      ? { x: COURT.hoop.x + rng.range(-1, 1), y: COURT.hoop.y + 0.9 }
      : { x: rng.range(-5, 5), y: rng.range(4, 8.5) };
  b.turbo = drive && p.turbo > 0.35;
  moveTo(p, b.target, intent, 0.1);
  intent.turbo = b.turbo;
}

function pickSpot(s: MatchState, p: MPlayer, rng: Rng): number {
  const taken = new Set<number>();
  for (const m of teamPlayers(s, p.team)) if (m.idx !== p.idx) taken.add((s.brains[m.idx] as Brain).spot);
  const holder = s.ball.state.kind === 'held' ? (s.players[s.ball.state.holder] as MPlayer) : null;
  const options = SPOTS.map((sp, i) => ({ i, sp })).filter((o) => !taken.has(o.i) && (!holder || dist(holder.pos, o.sp) > 3));
  if (options.length === 0) return rng.int(0, SPOTS.length - 1);
  return rng.pick(options).i;
}

function defense(s: MatchState, p: MPlayer, _b: Brain, intent: Intent, decide: boolean, rng: Rng, level: number): void {
  const attackers = opp(s, p);
  const mine = attackers[p.idx % 3] as MPlayer;
  const st = s.ball.state;
  const holder = st.kind === 'held' ? (s.players[st.holder] as MPlayer) : null;
  const onBall = holder !== null && holder.idx === mine.idx;
  const toHoop = norm(COURT.hoop.x - mine.pos.x, COURT.hoop.y - mine.pos.y);
  const gap = onBall ? 1.05 - level * 0.03 : clamp(dist(mine.pos, COURT.hoop) * 0.3, 1.2, 2.6);
  const target = { x: mine.pos.x + toHoop.x * gap, y: mine.pos.y + toHoop.y * gap };
  // Aide : se rapprocher du porteur s'il pénètre seul vers le cercle.
  if (!onBall && holder && distToHoop(holder.pos.x, holder.pos.y) < 3 && rng.chance(0.5)) {
    target.x = (target.x + holder.pos.x) / 2;
    target.y = (target.y + holder.pos.y) / 2;
  }
  moveTo(p, target, intent, 0.08);
  intent.turbo = dist(p.pos, target) > 2.5 && p.turbo > 0.3;
  if (!holder) return;
  if (holder.action === 'windup' || holder.action === 'dunk') {
    if (decide && dist(p.pos, holder.pos) < 1.7 && rng.chance(0.25 + level * 0.04)) intent.jump = true;
    return;
  }
  if (decide && onBall && dist(p.pos, holder.pos) < TUNING.stealRange && p.stealCd <= 0 && rng.chance(0.05 + level * 0.012)) intent.steal = true;
}
