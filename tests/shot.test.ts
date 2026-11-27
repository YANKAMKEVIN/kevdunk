import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/match/constants';
import { createMatch } from '../src/match/engine';
import { aiReleaseSpread, buildFlight, contestLevel, flightPos, makeProbability, shotKindFor, timingQuality, type ShotContext } from '../src/match/shot';
import type { MPlayer } from '../src/match/types';
import { team } from './helpers';

function shooter(r = 6): MPlayer {
  const s = createMatch({ teams: [team('A', r), team('B', 5)], humanTeam: null, target: 11, winBy2: false, seed: 2, assist: false });
  return s.players[0]!;
}
const ctx = (over: Partial<ShotContext> = {}): ShotContext => ({ kind: 'jumper', dist: 4, meter: TUNING.meterSweet, contest: 0, onFire: false, assist: false, fatigue: 0, ...over });

describe('tir', () => {
  it('la relâche parfaite est reconnue, l’assistance élargit la fenêtre', () => {
    expect(timingQuality(TUNING.meterSweet, false).perfect).toBe(true);
    const edge = TUNING.meterSweet + TUNING.perfectWindow * 1.3;
    expect(timingQuality(edge, false).perfect).toBe(false);
    expect(timingQuality(edge, true).perfect).toBe(true);
  });
  it('une relâche parfaite rend le tir bien plus sûr qu’une relâche ratée', () => {
    const p = shooter();
    const good = makeProbability(p, ctx());
    const bad = makeProbability(p, ctx({ meter: 0.35 }));
    expect(good.perfect).toBe(true);
    expect(good.prob).toBeGreaterThan(bad.prob + 0.3);
  });
  it('la gêne défensive, la distance et la fatigue font baisser la réussite', () => {
    const p = shooter();
    const base = makeProbability(p, ctx({ meter: 0.6 })).prob;
    expect(makeProbability(p, ctx({ meter: 0.6, contest: 1 })).prob).toBeLessThan(base);
    expect(makeProbability(p, ctx({ meter: 0.6, dist: 6 })).prob).toBeLessThan(base);
    expect(makeProbability(p, ctx({ meter: 0.6, fatigue: 1 })).prob).toBeLessThan(base);
    expect(makeProbability(p, ctx({ meter: 0.6, onFire: true })).prob).toBeGreaterThan(base);
  });
  it('de meilleures caractéristiques donnent de meilleurs pourcentages', () => {
    expect(makeProbability(shooter(9), ctx({ kind: 'long', dist: 7, meter: 0.6 })).prob).toBeGreaterThan(makeProbability(shooter(3), ctx({ kind: 'long', dist: 7, meter: 0.6 })).prob);
  });
  it('la probabilité reste bornée', () => {
    const p = shooter(10);
    const hi = makeProbability(p, ctx({ onFire: true, kind: 'layup' })).prob;
    const lo = makeProbability(shooter(1), ctx({ kind: 'long', dist: 12, meter: 0, contest: 1, fatigue: 1 })).prob;
    expect(hi).toBeLessThanOrEqual(0.97);
    expect(lo).toBeGreaterThanOrEqual(0.02);
  });
  it('le geste dépend de la distance : dunk, lay-up, mi-distance, lointain', () => {
    const p = shooter();
    p.pos = { x: 0, y: 2 };
    expect(shotKindFor(p)).toBe('dunk');
    p.pos = { x: 0, y: 3.6 };
    expect(shotKindFor(p)).toBe('layup');
    p.pos = { x: 0, y: 6 };
    expect(shotKindFor(p)).toBe('jumper');
    p.pos = { x: 0, y: 9 };
    expect(shotKindFor(p)).toBe('long');
  });
  it('un défenseur collé devant gêne, un défenseur loin non', () => {
    const s = createMatch({ teams: [team('A', 6), team('B', 6)], humanTeam: null, target: 11, winBy2: false, seed: 2, assist: false });
    const a = s.players[0]!;
    const d = s.players[3]!;
    a.pos = { x: 0, y: 6 };
    d.pos = { x: 0, y: 5.2 };
    expect(contestLevel(a, [d])).toBeGreaterThan(0.4);
    d.pos = { x: 5, y: 12 };
    expect(contestLevel(a, [d])).toBe(0);
  });
  it('la trajectoire part de la main et arrive sur l’arceau', () => {
    const p = shooter();
    p.pos = { x: 2, y: 7 };
    const f = buildFlight(p, 'jumper', true, false, 0.5, false, 1);
    expect(flightPos(f, 0).x).toBeCloseTo(2);
    const end = flightPos(f, f.dur);
    expect(end.x).toBeCloseTo(0);
    expect(end.z).toBeCloseTo(3.05);
    expect(flightPos(f, f.dur / 2).z).toBeGreaterThan(3.05);
  });
  it('l’IA vise mieux quand son niveau monte', () => {
    expect(aiReleaseSpread(9)).toBeLessThan(aiReleaseSpread(2));
  });
});
