import { describe, expect, it } from 'vitest';
import { CORDES, DUREE, RANGS, etatFilet, maille, natureDuPanier } from '../src/render/filet';

describe('filet et arceau', () => {
  it('un swish tire le filet d’un coup, puis il remonte et se calme', () => {
    expect(etatFilet('swish', 0).etire).toBe(0);
    expect(etatFilet('swish', 0.035).etire).toBeCloseTo(0.5, 6);
    expect(etatFilet('swish', 0.07).etire).toBeCloseTo(1, 6);
    // Le filet claque en remontant : il dépasse le repos vers le haut, sans excès.
    const creux = Math.min(...Array.from({ length: 80 }, (_, i) => etatFilet('swish', i * 0.01).etire));
    expect(creux).toBeLessThan(-0.1);
    expect(creux).toBeGreaterThanOrEqual(-0.25);
    expect(etatFilet('swish', DUREE.swish)).toEqual({ etire: 0, balance: 0, flexion: 0 });
  });

  it('un dunk plie l’arceau de quelques centimètres, un tir raté le fait vibrer sans tirer le filet', () => {
    const flex = Math.max(...Array.from({ length: 30 }, (_, i) => etatFilet('dunk', i * 0.01).flexion));
    expect(flex).toBeGreaterThan(0.05);
    expect(flex).toBeLessThanOrEqual(0.09);
    for (let t = 0; t < DUREE.arceau; t += 0.05) {
      expect(etatFilet('arceau', t).etire).toBe(0);
      expect(Math.abs(etatFilet('arceau', t).flexion)).toBeLessThanOrEqual(0.02);
    }
    expect(etatFilet('arceau', 0.02).balance).toBeGreaterThan(0.5);
  });

  it('reconnaît un swish : entré sans toucher l’arceau, hors dunk', () => {
    expect(natureDuPanier(false, false)).toBe('swish');
    expect(natureDuPanier(true, false)).toBe('panier');
    expect(natureDuPanier(false, true)).toBe('dunk');
    expect(natureDuPanier(true, true)).toBe('dunk');
  });

  it('le filet tressé se resserre vers le bas et ses rangs se décalent (losanges)', () => {
    const repos = etatFilet('aucune', 0);
    const haut = maille(0, 0, repos, 0);
    const bas = maille(RANGS, 0, repos, 0);
    expect(Math.hypot(haut.x, haut.profondeur)).toBeCloseTo(1, 6);
    expect(Math.hypot(bas.x, bas.profondeur)).toBeCloseTo(0.55, 6);
    expect(bas.y).toBeCloseTo(1, 6);
    // Rang impair décalé d'une demi-corde.
    expect(maille(0, 1, repos, 0).profondeur).toBeCloseTo(Math.sin((1 / CORDES) * 2 * Math.PI), 6);
    expect(maille(1, 1, repos, 0).profondeur).toBeCloseTo(Math.sin((1.5 / CORDES) * 2 * Math.PI), 6);
    // Étiré, le filet descend de 60 % au plus.
    const etire = maille(RANGS, 0, { etire: 1, balance: 0, flexion: 0 }, 0);
    expect(etire.y).toBeCloseTo(1.6, 6);
  });
});
