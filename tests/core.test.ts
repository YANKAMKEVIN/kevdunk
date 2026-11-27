import { describe, expect, it } from 'vitest';
import { createRng, hashString, shuffled } from '../src/core/rng';
import { angleDiff, clamp, distToSegment, norm } from '../src/core/vec';
import { COURT, clampToCourt, distToHoop, isBeyondArc, shotValue } from '../src/match/constants';

describe('rng', () => {
  it('est déterministe pour une même graine', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 50; i++) expect(a.next()).toBe(b.next());
  });
  it('reprend exactement depuis son état', () => {
    const a = createRng(7);
    a.next();
    const b = createRng(a.state());
    expect(b.next()).toBe(a.next());
  });
  it('int reste dans les bornes et pick refuse une liste vide', () => {
    const r = createRng(3);
    for (let i = 0; i < 200; i++) {
      const v = r.int(2, 5);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThanOrEqual(5);
    }
    expect(() => r.pick([])).toThrow();
  });
  it('shuffled garde les éléments et hashString est stable', () => {
    expect(shuffled([1, 2, 3, 4], createRng(1)).sort()).toEqual([1, 2, 3, 4]);
    expect(hashString('garage')).toBe(hashString('garage'));
    expect(hashString('garage')).not.toBe(hashString('laverie'));
  });
});

describe('vecteurs', () => {
  it('clamp, norm, angleDiff, distToSegment', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(norm(0, 0)).toEqual({ x: 0, y: 0 });
    expect(Math.hypot(norm(3, 4).x, norm(3, 4).y)).toBeCloseTo(1);
    expect(angleDiff(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(distToSegment({ x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(1);
  });
});

describe('géométrie du terrain', () => {
  it('un tir près du cercle vaut 1, derrière l’arc vaut 2', () => {
    expect(shotValue(0, 3)).toBe(1);
    expect(shotValue(0, COURT.hoop.y + COURT.arcRadius + 0.3)).toBe(2);
    expect(shotValue(6.8, 1)).toBe(2);
    expect(isBeyondArc(0, 9.4)).toBe(true);
    expect(isBeyondArc(0, 5)).toBe(false);
  });
  it('le point de check est derrière l’arc', () => {
    expect(distToHoop(COURT.checkPoint.x, COURT.checkPoint.y)).toBeGreaterThan(COURT.arcRadius);
  });
  it('clampToCourt garde les joueurs sur le toit', () => {
    const p = { x: 20, y: -4 };
    clampToCourt(p);
    expect(p.x).toBeLessThanOrEqual(COURT.halfWidth);
    expect(p.y).toBeGreaterThanOrEqual(0);
  });
});
