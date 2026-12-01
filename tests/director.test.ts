import { describe, expect, it } from 'vitest';
import { Director, anchorY, baseZoom, crowdJump, frameOn, slowScale } from '../src/render/director';
import { PAINT_KEEP, paintCrop } from '../src/render/court';
import { roofFans, ROOF_FANS } from '../src/render/crowd';

describe('réalisation (director)', () => {
  it('cadre serré en portrait, presque large en paysage', () => {
    expect(baseZoom(1280, 720)).toBeCloseTo(1.03);
    expect(baseZoom(412, 915)).toBeGreaterThan(1.3);
    expect(baseZoom(412, 915)).toBeLessThanOrEqual(1.42);
    expect(anchorY(412, 915)).toBe(0.5);
    expect(anchorY(1280, 720)).toBe(0.42);
  });

  it('le cadre couvre toujours tout l’écran, quel que soit le point visé', () => {
    for (const [w, h] of [[412, 915], [915, 412], [1280, 720]] as const) {
      for (const z of [1, 1.2, 1.6]) {
        for (const [fx, fy] of [[0, 0], [w, h], [w / 2, h / 3], [-500, 9999]]) {
          const v = frameOn(z, fx, fy, w, h);
          expect(v.ox).toBeLessThanOrEqual(0);
          expect(v.oy).toBeLessThanOrEqual(0);
          expect(w * v.zoom + v.ox).toBeGreaterThanOrEqual(w - 1e-6);
          expect(h * v.zoom + v.oy).toBeGreaterThanOrEqual(h - 1e-6);
        }
      }
    }
  });

  it('ralenti : 0,35 puis retour progressif à 1', () => {
    expect(slowScale(0.7, 0.75)).toBe(0.35);
    expect(slowScale(0.15, 0.75)).toBeGreaterThan(0.35);
    expect(slowScale(0.15, 0.75)).toBeLessThan(1);
    expect(slowScale(0, 0.75)).toBe(1);
  });

  it('le public saute en vague, et reste assis sans enthousiasme', () => {
    expect(crowdJump(0, 3, 1)).toBe(0);
    const hs = Array.from({ length: 10 }, (_, i) => crowdJump(1, i, 0.5));
    expect(Math.max(...hs)).toBeGreaterThan(0.5);
    expect(new Set(hs.map((h) => h.toFixed(2))).size).toBeGreaterThan(2);
  });

  it('un dunk zoome et ralentit, puis tout revient au calme', () => {
    const d = new Director();
    d.update(0.016, 200, 400);
    const before = d.view(412, 915).zoom;
    d.moment('dunk', 200, 300);
    d.update(0.016, 200, 400);
    expect(d.timeScale).toBeLessThan(1);
    expect(d.view(412, 915).zoom).toBeGreaterThan(before);
    for (let i = 0; i < 200; i++) d.update(0.016, 200, 400);
    expect(d.timeScale).toBe(1);
    expect(d.view(412, 915).zoom).toBeCloseTo(before, 3);
  });

  it('en mode calme (IA accélérée, mouvements réduits) : ni ralenti ni zoom, mais le public réagit', () => {
    const d = new Director();
    d.calm = true;
    const v0 = d.view(412, 915);
    d.moment('victoire', 100, 100);
    d.update(0.016, 100, 100);
    expect(d.timeScale).toBe(1);
    expect(d.view(412, 915)).toEqual(v0);
    expect(d.cheer).toBeGreaterThan(0.9);
  });
});

describe('décor peint et public', () => {
  it('le recadrage reste dans la partie utilisable de l’illustration', () => {
    for (const [w, h] of [[412, 300], [1280, 380], [915, 200], [200, 400]]) {
      const r = paintCrop(1536, 1024, w, h);
      expect(r.sx).toBeGreaterThanOrEqual(0);
      expect(r.sy).toBeGreaterThanOrEqual(-1e-6);
      expect(r.sx + r.sw).toBeLessThanOrEqual(1536 * PAINT_KEEP.w + 1e-6);
      expect(r.sy + r.sh).toBeLessThanOrEqual(1024 * PAINT_KEEP.h + 1e-6);
      expect(r.sw / r.sh).toBeCloseTo(w / h, 3);
    }
  });

  it('le public du toit est stable et laisse le poteau dégagé', () => {
    const a = roofFans('garage');
    expect(roofFans('garage')).toEqual(a);
    expect(a.length).toBeGreaterThan(ROOF_FANS - 4);
    for (const f of a) expect(Math.abs(f.x)).toBeGreaterThanOrEqual(1.1);
  });
});
