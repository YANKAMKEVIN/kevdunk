import { describe, expect, it } from 'vitest';
import { nomCourt, scoreAffiche, trajetPanier, VOL_MS } from '../src/ui/panier';

describe('le panier compte', () => {
  it('le jeton part du cercle, monte en arc, puis se pose sur le tableau en rétrécissant', () => {
    const de = { x: 200, y: 500 };
    const vers = { x: 60, y: 40 };
    const a = trajetPanier(de, vers, 0);
    const b = trajetPanier(de, vers, 1);
    expect(a.x).toBeCloseTo(200);
    expect(a.y).toBeCloseTo(500);
    expect(b.x).toBeCloseTo(60);
    expect(b.y).toBeCloseTo(40);
    expect(a.echelle).toBeGreaterThan(b.echelle);
    // À mi-course, l'arc passe au-dessus de la ligne droite.
    const m = trajetPanier(de, vers, 0.5);
    expect(m.y).toBeLessThan((de.y + vers.y) / 2);
    expect(VOL_MS).toBeLessThanOrEqual(700);
  });

  it("le tableau n'avance qu'à l'arrivée des points", () => {
    expect(scoreAffiche(7, 2)).toBe(5);
    expect(scoreAffiche(7, 0)).toBe(7);
    expect(scoreAffiche(1, 3)).toBe(0);
    expect(scoreAffiche(4, -1)).toBe(4);
  });

  it("le nom court perd l'article de tête, jamais le nom entier", () => {
    expect(nomCourt('Les Toits brûlants')).toBe('Toits brûlants');
    expect(nomCourt('Les Mécanos')).toBe('Mécanos');
    expect(nomCourt('La Couronne')).toBe('Couronne');
    expect(nomCourt("L'Usine")).toBe('Usine');
    expect(nomCourt('Kev Crew')).toBe('Kev Crew');
    expect(nomCourt('Les')).toBe('Les');
  });
});
