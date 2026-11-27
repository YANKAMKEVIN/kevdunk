import type { Rng } from '../core/rng';
import { COURT, TUNING } from '../match/constants';
import { timingQuality } from '../match/shot';
import type { Ratings } from '../match/types';

/**
 * Concours de tirs : 5 chariots de 5 ballons autour de l'arc, 60 secondes.
 * Le dernier ballon de chaque chariot (ballon doré) vaut 2 points.
 */
export const CONTEST_TIME = 60;
export const RACKS = 5;
export const BALLS_PER_RACK = 5;

export const RACK_SPOTS: readonly { x: number; y: number }[] = [-90, -45, 0, 45, 90].map((deg) => {
  const a = (deg * Math.PI) / 180;
  const r = COURT.arcRadius + 0.4;
  return { x: COURT.hoop.x + Math.sin(a) * r, y: COURT.hoop.y + Math.cos(a) * r };
});

export type ContestPhase = 'ready' | 'aim' | 'flight' | 'move' | 'done';

export interface ContestShot {
  rack: number;
  ball: number;
  make: boolean;
  value: number;
  perfect: boolean;
}

export interface ContestState {
  time: number;
  rack: number;
  ball: number;
  score: number;
  meter: number;
  phase: ContestPhase;
  phaseT: number;
  shots: ContestShot[];
  ratings: Ratings;
  lastMake: boolean | null;
  streak: number;
}

export function newContest(ratings: Ratings): ContestState {
  return { time: CONTEST_TIME, rack: 0, ball: 0, score: 0, meter: -1, phase: 'ready', phaseT: 1.2, shots: [], ratings, lastMake: null, streak: 0 };
}

export const isMoneyBall = (ball: number): boolean => ball === BALLS_PER_RACK - 1;

/** Probabilité de réussite au concours (pas de défenseur, seul le timing compte). */
export function contestProbability(ratings: Ratings, meter: number, streak: number): { prob: number; perfect: boolean } {
  const t = timingQuality(meter, false);
  let prob = 0.38 + (ratings.long - 5) * 0.045;
  if (t.perfect) prob = 0.9 + ratings.long * 0.008;
  else prob -= t.error * 1.6;
  if (streak >= 3) prob += 0.06;
  return { prob: Math.max(0.02, Math.min(0.98, prob)), perfect: t.perfect };
}

/** Avance le concours d'un pas ; `shoot` = bouton maintenu. */
export function stepContest(c: ContestState, shoot: boolean, dt: number, rng: Rng): ContestShot | null {
  if (c.phase === 'done') return null;
  if (c.phase === 'ready') {
    c.phaseT -= dt;
    if (c.phaseT <= 0) c.phase = 'aim';
    return null;
  }
  c.time = Math.max(0, c.time - dt);
  let result: ContestShot | null = null;
  if (c.phase === 'aim') {
    if (c.meter < 0 && shoot) c.meter = 0;
    else if (c.meter >= 0) {
      c.meter = Math.min(1, c.meter + dt / TUNING.meterTime);
      if (!shoot || c.meter >= 1) {
        const { prob, perfect } = contestProbability(c.ratings, c.meter, c.streak);
        const make = rng.chance(prob);
        const value = isMoneyBall(c.ball) ? 2 : 1;
        result = { rack: c.rack, ball: c.ball, make, value, perfect };
        c.shots.push(result);
        if (make) {
          c.score += value;
          c.streak++;
        } else c.streak = 0;
        c.lastMake = make;
        c.meter = -1;
        c.phase = 'flight';
        c.phaseT = 0.75;
      }
    }
  } else if (c.phase === 'flight' || c.phase === 'move') {
    c.phaseT -= dt;
    if (c.phaseT <= 0) {
      if (c.phase === 'flight') {
        c.ball++;
        if (c.ball >= BALLS_PER_RACK) {
          c.ball = 0;
          c.rack++;
          if (c.rack >= RACKS) {
            c.phase = 'done';
            return result;
          }
          c.phase = 'move';
          c.phaseT = 1.1;
        } else c.phase = 'aim';
      } else c.phase = 'aim';
    }
  }
  if (c.time <= 0 && c.phase !== 'flight') c.phase = 'done';
  return result;
}

export const contestMax = (): number => RACKS * (BALLS_PER_RACK + 1);
