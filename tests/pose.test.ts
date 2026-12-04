import { describe, expect, it } from 'vitest';
import { plier, poseOf, trainee, type PoseInput } from '../src/render/pose';

const base: PoseInput = { action: 'idle', speed: 0, moveX: 0, z: 0, side: 1, holder: false, defending: false, phase: 0, time: 0 };

describe('postures des joueurs', () => {
  it('au repos : pieds au sol, mains le long du corps', () => {
    const p = poseOf(base);
    expect(p.footL.dy).toBe(0);
    expect(p.footR.dy).toBe(0);
    expect(p.handL.dy).toBeGreaterThan(0.2);
    expect(p.handR.dy).toBeGreaterThan(0.2);
    expect(p.lean).toBe(0);
  });

  it('en course : un seul pied levé à la fois, et le buste penche dans le sens du déplacement', () => {
    for (let phase = 0; phase < 6.3; phase += 0.3) {
      const p = poseOf({ ...base, action: 'run', speed: 4, moveX: 1, phase });
      expect(Math.min(p.footL.dy, p.footR.dy)).toBe(0);
    }
    const a = poseOf({ ...base, action: 'run', speed: 4, moveX: 1, phase: 1.57 });
    expect(a.footL.dy).toBeGreaterThan(0.08);
    expect(a.lean).toBeGreaterThan(0);
    expect(poseOf({ ...base, action: 'run', speed: 4, moveX: -1, phase: 1.57 }).lean).toBeLessThan(0);
  });

  it('en défense : jambes fléchies et écartées, bras larges', () => {
    const d = poseOf({ ...base, defending: true });
    const r = poseOf(base);
    expect(d.crouch).toBeGreaterThan(r.crouch);
    expect(d.footR.dx - d.footL.dx).toBeGreaterThan(r.footR.dx - r.footL.dx);
    expect(d.handR.dx - d.handL.dx).toBeGreaterThan(0.4);
  });

  it('en dribble : la main forte descend vers le ballon, du bon côté', () => {
    const d = poseOf({ ...base, holder: true, side: 1 });
    expect(d.handR.dx).toBeGreaterThan(0.1);
    expect(d.handR.dy).toBeGreaterThan(0.2);
    const g = poseOf({ ...base, holder: true, side: -1 });
    expect(g.handL.dx).toBeLessThan(-0.1);
  });

  it('tir, dunk et contre : la main forte passe au-dessus de l’épaule', () => {
    for (const action of ['windup', 'dunk', 'jump'] as const) {
      const p = poseOf({ ...base, action, z: 0.6 });
      expect(p.handR.dy).toBeLessThan(-0.25);
    }
    const dunk = poseOf({ ...base, action: 'dunk', z: 1 });
    expect(Math.max(dunk.footL.dy, dunk.footR.dy)).toBeGreaterThan(0.15);
    expect(dunk.handL.dy).toBeGreaterThan(dunk.handR.dy);
  });

  it('interception : bras tendu loin du corps, joie : bras en V', () => {
    expect(poseOf({ ...base, action: 'steal', side: -1 }).handL.dx).toBeLessThan(-0.3);
    const j = poseOf({ ...base, action: 'celebrate', time: 0.2 });
    expect(j.handL.dy).toBeLessThan(-0.3);
    expect(j.handR.dy).toBeLessThan(-0.3);
    expect(j.hop).toBeGreaterThan(0);
  });
});

describe('membre à deux os', () => {
  it('garde la longueur des os et atteint la cible à portée', () => {
    const j = plier(0, 0, 0.3, 1.2, 1, 1, 1);
    expect(Math.hypot(j.jx, j.jy)).toBeCloseTo(1, 5);
    expect(Math.hypot(j.ex - j.jx, j.ey - j.jy)).toBeCloseTo(1, 5);
    expect(j.ex).toBeCloseTo(0.3, 5);
    expect(j.ey).toBeCloseTo(1.2, 5);
  });

  it('le sens choisit le côté du pli', () => {
    expect(plier(0, 0, 0, 1.2, 1, 1, 1).jx).toBeLessThan(0);
    expect(plier(0, 0, 0, 1.2, 1, 1, -1).jx).toBeGreaterThan(0);
  });

  it('cible hors de portée : le membre se tend vers elle sans s’allonger', () => {
    const j = plier(0, 0, 0, 5, 1, 1, 1);
    expect(j.ey).toBeLessThanOrEqual(2);
    expect(j.ey).toBeGreaterThan(1.99);
    expect(Number.isFinite(plier(0, 0, 0, 0, 1, 1, 1).jx)).toBe(true);
  });
});

describe('traînée du ballon', () => {
  it('visible en tir et en passe seulement, plus marquée vers le ballon', () => {
    expect(trainee('held', 3, 9, false)).toBeNull();
    expect(trainee('loose', 3, 9, false)).toBeNull();
    const a = trainee('shot', 0, 9, false)!;
    const b = trainee('shot', 7, 9, false)!;
    expect(b.alpha).toBeGreaterThan(a.alpha);
    expect(b.r).toBeGreaterThan(a.r);
    expect(trainee('shot', 7, 9, true)!.alpha).toBeGreaterThan(b.alpha);
    expect(trainee('pass', 7, 9, false)!.alpha).toBeLessThan(b.alpha);
  });
});
