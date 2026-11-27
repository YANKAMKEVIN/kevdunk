import { createRng, type Rng } from '../core/rng';
import { clamp, dist, norm } from '../core/vec';
import { COURT, TUNING, clampToCourt, isBeyondArc } from './constants';
import { checkWinner, doJump, doPass, holderOf, nearestTo, pickPassTarget, releaseShot, scoreBasket, startShot, trySteal, turnover } from './actions';
import { aiIntent, idleIntent, type Intent } from './ai';
import { updateBall } from './ball';
import { setupCheck, teamPlayers } from './setup';
import type { Input, MPlayer, MatchState, Side } from './types';

export { createMatch } from './setup';

/** Traduit les commandes humaines en intention pour le joueur contrôlé. */
function humanIntent(s: MatchState, p: MPlayer, input: Input): Intent {
  const it = idleIntent();
  it.mx = input.moveX;
  it.my = input.moveY;
  it.turbo = input.turbo;
  const offense = p.team === s.possession;
  const holder = holderOf(s);
  if (offense) {
    if (holder === p) {
      it.shootHeld = input.shoot;
      if (input.pass) {
        const t = pickPassTarget(s, p, input.moveX, input.moveY);
        if (t) it.pass = t.idx;
      }
    } else if (input.shoot && !s.prevShoot) {
      it.jump = true;
    }
  } else {
    if (input.shoot && !s.prevShoot) it.jump = true;
    if (input.pass) it.steal = true;
  }
  return it;
}

/** Fait avancer le match d'un pas fixe. */
export function stepMatch(s: MatchState, input: Input, dt: number = TUNING.dt): void {
  const rng = createRng(s.rngState);
  s.tick++;
  if (s.events.length > 400) s.events.splice(0, s.events.length - 200);
  if (s.phase === 'over') {
    animateOnly(s, dt);
    updateBall(s, dt, rng);
    s.rngState = rng.state();
    return;
  }
  if (s.phase === 'scored') {
    s.phaseT -= dt;
    animateOnly(s, dt);
    updateBall(s, dt, rng);
    if (s.phaseT <= 0) {
      setupCheck(s, (1 - s.possession) as Side, true);
    }
    s.rngState = rng.state();
    return;
  }
  if (s.phase === 'check') {
    s.phaseT -= dt;
    if (s.phaseT <= 0) {
      s.phase = 'live';
      s.events.push({ type: 'check', team: s.possession });
    }
    s.rngState = rng.state();
    return;
  }
  live(s, input, dt, rng);
  s.prevShoot = input.shoot;
  s.rngState = rng.state();
}

function live(s: MatchState, input: Input, dt: number, rng: Rng): void {
  s.clock += dt;
  const st = s.ball.state;
  if (st.kind === 'held' || st.kind === 'pass') s.shotClock -= dt;
  if (s.shotClock <= 0 && st.kind === 'held') {
    s.events.push({ type: 'buzzer' });
    turnover(s, 'Fin des 14 secondes');
    return;
  }
  if (!s.suddenDeath && s.clock >= TUNING.maxMatchSeconds) {
    s.suddenDeath = true;
    checkWinner(s);
    if (s.phase === 'over') return;
  }
  // Changement de joueur en défense.
  const human = s.cfg.humanTeam;
  if (human !== null && input.swap && s.possession !== human) {
    const mates = teamPlayers(s, human).filter((m) => m.idx !== s.controlled);
    s.controlled = nearestTo(mates, s.ball.pos).idx;
  }
  for (const p of s.players) {
    const it = human !== null && !s.autopilot && p.idx === s.controlled ? humanIntent(s, p, input) : aiIntent(s, p, dt, rng);
    applyIntent(s, p, it, dt, rng);
    if (s.phase !== 'live') return;
  }
  separate(s);
  updateBall(s, dt, rng);
  const h = holderOf(s);
  if (h && s.needsClear && h.team === s.possession && isBeyondArc(h.pos.x, h.pos.y)) {
    s.needsClear = false;
    s.events.push({ type: 'clear', team: h.team });
  }
}

function applyIntent(s: MatchState, p: MPlayer, it: Intent, dt: number, rng: Rng): void {
  p.stealCd = Math.max(0, p.stealCd - dt);
  if (p.fireT > 0) p.fireT = Math.max(0, p.fireT - dt);
  p.actionT += dt;
  const holder = holderOf(s);
  const hasBall = holder === p;
  // Actions.
  if (hasBall) {
    if (p.action === 'windup') {
      p.meter = Math.min(1, p.meter + dt / TUNING.meterTime);
      if (!it.shootHeld || p.meter >= 1) releaseShot(s, p, rng);
    } else if (p.action === 'dunk') {
      if (p.actionT >= 0.42) releaseShot(s, p, rng);
    } else if (it.shootHeld && p.action !== 'stunned') {
      startShot(s, p, rng);
    } else if (it.pass >= 0) {
      const to = s.players[it.pass];
      if (to && to.team === p.team && to !== p) doPass(s, p, to);
    }
  } else {
    if (it.steal) trySteal(s, p, rng);
    if (it.jump) doJump(p);
  }
  if (s.phase !== 'live') return;
  // Déplacement.
  const stunned = p.action === 'stunned';
  if (stunned && p.actionT > 0.55) p.action = 'idle';
  if ((p.action === 'steal' && p.actionT > 0.3) || (p.action === 'jump' && p.z <= 0 && p.actionT > 0.2)) p.action = 'idle';
  let mx = it.mx;
  let my = it.my;
  const m = Math.hypot(mx, my);
  if (m > 1) {
    mx /= m;
    my /= m;
  }
  let speed = TUNING.baseSpeed + p.def.ratings.speed * TUNING.speedPerRating;
  if (hasBall) speed *= 0.93;
  const turbo = it.turbo && p.turbo > 0.05 && m > 0.2;
  if (turbo) {
    speed *= TUNING.turboMult;
    p.turbo = Math.max(0, p.turbo - TUNING.turboDrain * dt);
  } else {
    p.turbo = Math.min(1, p.turbo + TUNING.turboRegen * dt);
  }
  if (p.fireT > 0) speed *= 1.06;
  if (p.action === 'windup' || stunned) speed *= p.action === 'windup' ? 0.08 : 0.2;
  if (p.action === 'dunk') {
    const d = norm(COURT.hoop.x - p.pos.x, COURT.hoop.y + 0.35 - p.pos.y);
    mx = d.x;
    my = d.y;
    speed = 5.5;
  }
  if (p.z > 0 && p.action !== 'dunk') speed *= 0.5;
  const tx = mx * speed;
  const ty = my * speed;
  const a = TUNING.accel * dt;
  p.vel.x += clamp(tx - p.vel.x, -a, a);
  p.vel.y += clamp(ty - p.vel.y, -a, a);
  p.pos.x += p.vel.x * dt;
  p.pos.y += p.vel.y * dt;
  clampToCourt(p.pos);
  if (Math.hypot(p.vel.x, p.vel.y) > 0.4) p.facing = Math.atan2(p.vel.y, p.vel.x);
  else if (hasBall || p.team === s.possession) p.facing = Math.atan2(COURT.hoop.y - p.pos.y, COURT.hoop.x - p.pos.x);
  else if (holder) p.facing = Math.atan2(holder.pos.y - p.pos.y, holder.pos.x - p.pos.x);
  if (p.action === 'idle' && Math.hypot(p.vel.x, p.vel.y) > 0.5) p.action = 'run';
  else if (p.action === 'run' && Math.hypot(p.vel.x, p.vel.y) <= 0.5) p.action = 'idle';
  // Saut.
  if (p.z > 0 || p.vz > 0) {
    p.vz -= TUNING.gravity * dt;
    p.z = Math.max(0, p.z + p.vz * dt);
    if (p.z === 0) p.vz = 0;
  }
}

/** Les joueurs ne se traversent pas. */
function separate(s: MatchState): void {
  const r2 = TUNING.playerRadius * 2;
  for (let i = 0; i < s.players.length; i++) {
    for (let j = i + 1; j < s.players.length; j++) {
      const a = s.players[i] as MPlayer;
      const b = s.players[j] as MPlayer;
      const d = dist(a.pos, b.pos);
      if (d >= r2 || d < 1e-6) continue;
      const push = (r2 - d) / 2;
      const nx = (a.pos.x - b.pos.x) / d;
      const ny = (a.pos.y - b.pos.y) / d;
      const wa = a.action === 'dunk' ? 0.1 : 1;
      const wb = b.action === 'dunk' ? 0.1 : 1;
      a.pos.x += nx * push * wa;
      a.pos.y += ny * push * wa;
      b.pos.x -= nx * push * wb;
      b.pos.y -= ny * push * wb;
    }
  }
}

/** Hors du jeu actif : les joueurs finissent leur saut et leurs animations. */
function animateOnly(s: MatchState, dt: number): void {
  for (const p of s.players) {
    p.actionT += dt;
    p.vel.x *= 0.85;
    p.vel.y *= 0.85;
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    if (p.z > 0 || p.vz > 0) {
      p.vz -= TUNING.gravity * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
    }
    if (p.action === 'celebrate' && p.z === 0 && p.actionT < 0.6 && p.actionT > 0.1) p.vz = 3;
  }
}

/** Joue le match entier sans humain (tests, simulation). */
export function simulateToEnd(s: MatchState, maxTicks = 60 * 60 * 15): MatchState {
  const none: Input = { moveX: 0, moveY: 0, turbo: false, shoot: false, pass: false, swap: false };
  for (let i = 0; i < maxTicks && s.phase !== 'over'; i++) {
    stepMatch(s, none);
    s.events.length = 0;
  }
  return s;
}

export { scoreBasket };
