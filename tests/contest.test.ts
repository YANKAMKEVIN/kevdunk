import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { TUNING } from '../src/match/constants';
import { BALLS_PER_RACK, RACKS, RACK_SPOTS, contestMax, contestProbability, isMoneyBall, newContest, stepContest } from '../src/tour/contest';
import { flat } from './helpers';

function play(perfect: boolean, seed = 1) {
  const c = newContest(flat(7));
  const rng = createRng(seed);
  for (let i = 0; i < 60 * 90 && c.phase !== 'done'; i++) {
    const hold = c.meter < 0 || c.meter < (perfect ? TUNING.meterSweet : 0.3);
    stepContest(c, hold, TUNING.dt, rng);
  }
  return c;
}

describe('concours de tirs', () => {
  it('5 chariots de 5 ballons tout autour de l’arc', () => {
    expect(RACK_SPOTS).toHaveLength(RACKS);
    expect(isMoneyBall(BALLS_PER_RACK - 1)).toBe(true);
    expect(contestMax()).toBe(30);
  });
  it('relâcher parfaitement marque beaucoup plus que relâcher trop tôt', () => {
    const good = play(true);
    const bad = play(false);
    expect(good.phase).toBe('done');
    expect(good.shots.length).toBeGreaterThan(15);
    expect(good.score).toBeGreaterThan(bad.score + 8);
  });
  it('le ballon doré vaut 2 points', () => {
    const c = play(true, 3);
    const money = c.shots.filter((s) => isMoneyBall(s.ball));
    expect(money.every((s) => s.value === 2)).toBe(true);
    expect(c.score).toBe(c.shots.filter((s) => s.make).reduce((a, s) => a + s.value, 0));
  });
  it('le chrono arrête le concours', () => {
    const c = newContest(flat(5));
    const rng = createRng(1);
    for (let i = 0; i < 60 * 70; i++) stepContest(c, false, TUNING.dt, rng);
    expect(c.phase).toBe('done');
    expect(c.time).toBe(0);
  });
  it('la série améliore légèrement la réussite', () => {
    expect(contestProbability(flat(5), 0.5, 3).prob).toBeGreaterThan(contestProbability(flat(5), 0.5, 0).prob);
  });
});
