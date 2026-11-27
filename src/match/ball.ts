import type { Rng } from '../core/rng';
import { clamp, dist } from '../core/vec';
import { COURT, TUNING } from './constants';
import { changePossession, scoreBasket, turnover } from './actions';
import { flightPos } from './shot';
import type { MPlayer, MatchState } from './types';

/** Avance le ballon selon son état (tenu, passe, tir, libre, filet). */
export function updateBall(s: MatchState, dt: number, rng: Rng): void {
  const b = s.ball;
  const st = b.state;
  switch (st.kind) {
    case 'held': {
      const h = s.players[st.holder] as MPlayer;
      const fx = Math.cos(h.facing);
      const fy = Math.sin(h.facing);
      if (h.action === 'windup' || h.action === 'dunk') {
        b.pos = { x: h.pos.x + fx * 0.15, y: h.pos.y + fy * 0.15 };
        b.z = h.def.look.height + 0.25 + h.z;
      } else {
        const speed = Math.hypot(h.vel.x, h.vel.y);
        b.bounce += dt * (3.2 + speed * 0.5);
        const phase = b.bounce % 1;
        b.pos = { x: h.pos.x + fx * 0.32 + -fy * 0.22, y: h.pos.y + fy * 0.32 + fx * 0.22 };
        b.z = 0.12 + Math.abs(Math.cos(phase * Math.PI)) * 0.85;
        if (phase < dt * 3.5) s.events.push({ type: 'bounce' });
      }
      break;
    }
    case 'pass': {
      st.t += dt;
      const u = clamp(st.t / st.dur, 0, 1);
      b.pos = { x: st.start.x + (st.end.x - st.start.x) * u, y: st.start.y + (st.end.y - st.start.y) * u };
      b.z = 1.25 + Math.sin(u * Math.PI) * 0.45;
      const from = s.players[st.from] as MPlayer;
      for (const o of s.players) {
        if (o.team === from.team || st.tested.includes(o.idx) || o.action === 'stunned') continue;
        if (dist(o.pos, b.pos) < 0.62 && u > 0.15) {
          st.tested.push(o.idx);
          const chance = clamp(0.22 + o.def.ratings.defense * 0.035 - from.def.ratings.pass * 0.02, 0.08, 0.5);
          if (rng.chance(chance)) {
            o.stats.stl++;
            changePossession(s, o, true);
            s.events.push({ type: 'steal', team: o.team, player: o.idx });
            return;
          }
        }
      }
      if (u >= 1) {
        const to = s.players[st.to] as MPlayer;
        if (dist(to.pos, b.pos) < TUNING.catchRange * 2.2) {
          changePossession(s, to, false);
          s.events.push({ type: 'catch', team: to.team, player: to.idx });
        } else {
          const vx = (st.end.x - st.start.x) / st.dur;
          const vy = (st.end.y - st.start.y) / st.dur;
          b.state = { kind: 'loose', vel: { x: vx * 0.4, y: vy * 0.4 }, vz: 0.5, lastTeam: from.team, age: 0 };
        }
      }
      break;
    }
    case 'shot': {
      const f = st.flight;
      f.t += dt;
      const p = flightPos(f, f.t);
      b.pos = { x: p.x, y: p.y };
      b.z = p.z;
      if (f.t >= f.dur) {
        if (f.make) {
          if (f.illegal) {
            turnover(s, 'Balle non sortie !');
          } else {
            scoreBasket(s, f.shooter, f.value, f.kind);
          }
        } else {
          const shooter = s.players[f.shooter] as MPlayer;
          shooter.streak = 0;
          s.events.push({ type: 'rim', team: shooter.team, player: shooter.idx });
          const ang = Math.atan2(f.end.y - COURT.hoop.y, f.end.x - COURT.hoop.x) + rng.range(-0.9, 0.9);
          const spd = rng.range(2.2, 4.4);
          b.state = { kind: 'loose', vel: { x: Math.cos(ang) * spd, y: Math.abs(Math.sin(ang)) * spd + 1.2 }, vz: rng.range(1.5, 3.2), lastTeam: shooter.team, age: 0 };
        }
      }
      break;
    }
    case 'loose':
      updateLoose(s, dt, rng);
      break;
    case 'net':
      st.t += dt;
      b.pos = { x: COURT.hoop.x, y: COURT.hoop.y + Math.min(st.t, 0.4) * 0.6 };
      b.z = Math.max(0.12, COURT.rimHeight - st.t * st.t * 9);
      break;
  }
}

function updateLoose(s: MatchState, dt: number, rng: Rng): void {
  const b = s.ball;
  const st = b.state;
  if (st.kind !== 'loose') return;
  st.age += dt;
  st.vz -= TUNING.ballGravity * dt;
  b.pos.x += st.vel.x * dt;
  b.pos.y += st.vel.y * dt;
  b.z += st.vz * dt;
  if (b.z <= 0.12) {
    b.z = 0.12;
    if (st.vz < -1) s.events.push({ type: 'bounce' });
    st.vz = Math.abs(st.vz) * 0.62;
    st.vel.x *= 0.82;
    st.vel.y *= 0.82;
    if (st.vz < 0.4) st.vz = 0;
  }
  // Grillage autour du toit : le ballon rebondit au lieu de sortir.
  const hw = COURT.halfWidth - 0.2;
  if (Math.abs(b.pos.x) > hw) {
    b.pos.x = Math.sign(b.pos.x) * hw;
    st.vel.x *= -0.6;
  }
  if (b.pos.y < 0.2 || b.pos.y > COURT.depth - 0.2) {
    b.pos.y = clamp(b.pos.y, 0.2, COURT.depth - 0.2);
    st.vel.y *= -0.6;
  }
  if (st.age < 0.12) return;
  const grabbers = s.players.filter((p) => {
    if (p.action === 'stunned') return false;
    const reach = p.def.look.height * 1.28 + p.z + 0.15;
    return dist(p.pos, b.pos) < TUNING.reboundReach + (p.z > 0.2 ? 0.2 : 0) && b.z <= reach;
  });
  if (grabbers.length === 0) return;
  let total = 0;
  for (const g of grabbers) total += g.def.ratings.rebound + 2 + g.z * 4;
  let roll = rng.next() * total;
  let winner = grabbers[0] as MPlayer;
  for (const g of grabbers) {
    roll -= g.def.ratings.rebound + 2 + g.z * 4;
    if (roll <= 0) {
      winner = g;
      break;
    }
  }
  winner.stats.reb++;
  const offensive = winner.team === s.possession;
  changePossession(s, winner, !offensive);
  s.shotClock = TUNING.shotClock;
  s.events.push({ type: 'rebound', team: winner.team, player: winner.idx, value: offensive ? 1 : 0 });
}
