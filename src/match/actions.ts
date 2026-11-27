import type { Rng } from '../core/rng';
import { clamp, dist, distToSegment, norm } from '../core/vec';
import { COURT, TUNING, distToHoop, isBeyondArc } from './constants';
import { aiReleaseSpread, buildFlight, contestLevel, isAutoShot, makeProbability, shotKindFor } from './shot';
import { setupCheck, teamPlayers } from './setup';
import type { MPlayer, MatchState, ShotKind, Side } from './types';

export const holderOf = (s: MatchState): MPlayer | null =>
  s.ball.state.kind === 'held' ? (s.players[s.ball.state.holder] as MPlayer) : null;

export const isHuman = (s: MatchState, p: MPlayer): boolean => s.cfg.humanTeam === p.team && s.controlled === p.idx;

const opponents = (s: MatchState, p: MPlayer): MPlayer[] => teamPlayers(s, (1 - p.team) as Side);

/** Arme un tir : jauge pour un tir en suspension, élan direct pour un dunk. */
export function startShot(s: MatchState, p: MPlayer, rng: Rng): void {
  if (p.action === 'windup' || p.action === 'dunk') return;
  const kind = shotKindFor(p);
  if (isAutoShot(kind)) {
    p.action = 'dunk';
    p.actionT = 0;
    p.vz = TUNING.jumpVel * 1.15;
    s.events.push({ type: 'dunk', team: p.team, player: p.idx });
    return;
  }
  p.action = 'windup';
  p.actionT = 0;
  p.meter = 0;
  p.vz = kind === 'layup' ? TUNING.jumpVel * 0.9 : TUNING.jumpVel * 0.82;
  const level = s.cfg.teams[p.team].ai;
  const b = s.brains[p.idx];
  if (b) b.releaseAt = clamp(TUNING.meterSweet + gauss(rng) * aiReleaseSpread(level), 0.3, 1);
  s.events.push({ type: 'shot', team: p.team, player: p.idx });
}

function gauss(rng: Rng): number {
  const u = Math.max(1e-6, rng.next());
  const v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Lâche le ballon : tire au sort la réussite, puis lance la trajectoire. */
export function releaseShot(s: MatchState, p: MPlayer, rng: Rng): void {
  const kind = shotKindFor(p);
  const defenders = opponents(s, p);
  const contest = contestLevel(p, defenders);
  const meter = p.meter < 0 ? TUNING.meterSweet : p.meter;
  const { prob, perfect } = makeProbability(p, {
    kind: p.action === 'dunk' ? 'dunk' : kind === 'dunk' ? 'layup' : kind,
    dist: distToHoop(p.pos.x, p.pos.y),
    meter,
    contest,
    onFire: p.fireT > 0,
    assist: s.cfg.assist && s.cfg.humanTeam === p.team,
    fatigue: 1 - p.turbo,
  });
  const finalKind = p.action === 'dunk' ? 'dunk' : kind === 'dunk' ? 'layup' : kind;
  p.meter = -1;
  p.action = 'idle';
  p.stats.fga++;
  // Contre : un défenseur en l'air, proche et devant le tireur.
  for (const d of defenders) {
    if (d.z < 0.3 || dist(d.pos, p.pos) > TUNING.blockRange) continue;
    const chance = clamp(0.16 + (d.def.ratings.defense - p.def.ratings.shot) * 0.04 + (d.def.look.height - p.def.look.height) * 0.5 - (finalKind === 'dunk' ? 0.08 : 0), 0.04, 0.45);
    if (rng.chance(chance)) {
      d.stats.blk++;
      const away = norm(p.pos.x - COURT.hoop.x, p.pos.y - COURT.hoop.y);
      s.ball.pos = { x: p.pos.x, y: p.pos.y };
      s.ball.z = p.def.look.height + 0.4;
      s.ball.state = { kind: 'loose', vel: { x: away.x * 5 + rng.range(-1.5, 1.5), y: away.y * 5 }, vz: 2.5, lastTeam: d.team, age: 0 };
      s.events.push({ type: 'block', team: d.team, player: d.idx });
      p.streak = 0;
      return;
    }
  }
  const make = rng.chance(prob);
  const illegal = s.needsClear;
  if (perfect) {
    p.stats.perfect++;
    s.events.push({ type: 'perfect', team: p.team, player: p.idx });
  }
  const flight = buildFlight(p, finalKind, make, perfect, prob, illegal, rng.chance(0.5) ? 1 : -1);
  s.ball.state = { kind: 'shot', flight };
  s.ball.pos = { x: flight.start.x, y: flight.start.y };
  s.ball.z = flight.start.z;
}

/** Passe vers un coéquipier ; le ballon voyage et peut être intercepté. */
export function doPass(s: MatchState, from: MPlayer, to: MPlayer): void {
  const d = dist(from.pos, to.pos);
  const lead = clamp(d / TUNING.passSpeed, 0.12, 0.6);
  const end = { x: to.pos.x + to.vel.x * lead * 0.6, y: to.pos.y + to.vel.y * lead * 0.6 };
  s.ball.state = { kind: 'pass', from: from.idx, to: to.idx, t: 0, dur: lead, start: { ...from.pos }, end, tested: [] };
  s.lastPass = { from: from.idx, to: to.idx, time: s.clock };
  s.events.push({ type: 'pass', team: from.team, player: from.idx });
}

/** Coéquipier le mieux placé dans la direction visée (ou le plus démarqué). */
export function pickPassTarget(s: MatchState, from: MPlayer, dirX: number, dirY: number): MPlayer | null {
  const mates = teamPlayers(s, from.team).filter((m) => m.idx !== from.idx);
  const aim = Math.hypot(dirX, dirY) > 0.3 ? norm(dirX, dirY) : null;
  let best: MPlayer | null = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const v = norm(m.pos.x - from.pos.x, m.pos.y - from.pos.y);
    const open = Math.min(...opponents(s, from).map((o) => dist(o.pos, m.pos)));
    const lane = Math.min(...opponents(s, from).map((o) => distToSegment(o.pos, from.pos, m.pos)));
    let score = open * 0.6 + Math.min(lane, 2) * 0.8 - distToHoop(m.pos.x, m.pos.y) * 0.12;
    if (aim) score += (v.x * aim.x + v.y * aim.y) * 4;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

/** Tentative d'interception sur le porteur. */
export function trySteal(s: MatchState, d: MPlayer, rng: Rng): void {
  if (d.stealCd > 0 || d.action === 'stunned') return;
  d.stealCd = TUNING.stealCooldown;
  d.action = 'steal';
  d.actionT = 0;
  const h = holderOf(s);
  if (!h || h.team === d.team || dist(h.pos, d.pos) > TUNING.stealRange) return;
  if (h.action === 'dunk') return;
  const chance = clamp(0.2 + (d.def.ratings.defense - h.def.ratings.handle) * 0.045 + (h.action === 'windup' ? 0.15 : 0), 0.04, 0.6);
  if (rng.chance(chance)) {
    h.meter = -1;
    h.action = 'stunned';
    h.actionT = 0;
    d.stats.stl++;
    changePossession(s, d, true);
    s.events.push({ type: 'steal', team: d.team, player: d.idx });
  }
}

export function doJump(p: MPlayer): void {
  if (p.z > 0.01 || p.action === 'stunned') return;
  p.vz = TUNING.jumpVel * (0.9 + p.def.ratings.rebound * 0.02);
  p.action = 'jump';
  p.actionT = 0;
}

/** Donne le ballon à `p` ; si son équipe n'avait pas la possession, elle doit sortir la balle. */
export function changePossession(s: MatchState, p: MPlayer, defensive: boolean): void {
  s.ball.state = { kind: 'held', holder: p.idx };
  if (p.team !== s.possession || defensive) {
    const switched = p.team !== s.possession;
    s.possession = p.team;
    s.needsClear = switched ? !isBeyondArc(p.pos.x, p.pos.y) : s.needsClear;
    if (switched) {
      s.shotClock = TUNING.shotClock;
      s.lastPass = null;
    }
  }
  if (s.cfg.humanTeam !== null) {
    if (p.team === s.cfg.humanTeam) s.controlled = p.idx;
    else if (s.controlled < 0 || (s.players[s.controlled] as MPlayer).team !== s.cfg.humanTeam) s.controlled = nearestTo(teamPlayers(s, s.cfg.humanTeam), p.pos).idx;
  }
}

export function nearestTo(list: readonly MPlayer[], pos: { x: number; y: number }): MPlayer {
  let best = list[0] as MPlayer;
  for (const p of list) if (dist(p.pos, pos) < dist(best.pos, pos)) best = p;
  return best;
}

/** Perte de balle (24 s, panier illégal) : remise en jeu adverse. */
export function turnover(s: MatchState, reason: string): void {
  const team = (1 - s.possession) as Side;
  s.events.push({ type: 'turnover', team, text: reason });
  for (const p of teamPlayers(s, s.possession)) p.streak = Math.min(p.streak, 0);
  setupCheck(s, team, true);
}

/** Panier réussi : points, séries, « en feu », puis remise en jeu adverse. */
export function scoreBasket(s: MatchState, shooterIdx: number, value: number, kind: ShotKind = 'jumper'): void {
  const p = s.players[shooterIdx] as MPlayer;
  if (kind === 'dunk') p.stats.dunks++;
  s.score[p.team] += value;
  const lead = s.score[p.team] - s.score[1 - p.team];
  if (lead > s.maxLead[p.team]) s.maxLead[p.team] = lead;
  p.stats.pts += value;
  p.stats.fgm++;
  if (value === 2) p.stats.longMade++;
  if (s.lastPass && s.lastPass.to === p.idx && s.clock - s.lastPass.time < 3) {
    const passer = s.players[s.lastPass.from] as MPlayer;
    if (passer.team === p.team) passer.stats.ast++;
  }
  p.streak++;
  for (const o of s.players) if (o.team !== p.team) o.streak = 0;
  if (p.streak >= TUNING.fireStreak && p.fireT <= 0) {
    p.fireT = TUNING.fireDuration;
    s.events.push({ type: 'fire', team: p.team, player: p.idx });
  }
  s.events.push({ type: 'score', team: p.team, player: p.idx, value });
  s.phase = 'scored';
  s.phaseT = TUNING.scorePause;
  s.ball.state = { kind: 'net', t: 0 };
  s.ball.pos = { x: COURT.hoop.x, y: COURT.hoop.y };
  for (const o of s.players) {
    o.meter = -1;
    o.action = o.team === p.team ? 'celebrate' : 'sulk';
    o.actionT = 0;
  }
  checkWinner(s);
}

export function checkWinner(s: MatchState): void {
  const [a, b] = s.score;
  const target = s.cfg.target;
  const cap = target + 4;
  for (const t of [0, 1] as const) {
    const mine = t === 0 ? a : b;
    const theirs = t === 0 ? b : a;
    const reached = mine >= target && (!s.cfg.winBy2 || mine - theirs >= 2 || mine >= cap);
    if (reached || (s.suddenDeath && mine > theirs)) {
      s.winner = t;
      s.phase = 'over';
      s.phaseT = 0;
      s.events.push({ type: 'over', team: t });
      return;
    }
  }
}
