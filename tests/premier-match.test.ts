import { describe, expect, it } from 'vitest';
import { skipIntro } from '../src/ui/screens/matchday';

describe('premier match sans écran d’avant-match', () => {
  it('depuis l’accueil, le tout premier match part directement', () => {
    expect(skipIntro(0, true)).toBe(true);
  });
  it('ensuite, l’écran VS présente l’adversaire', () => {
    expect(skipIntro(1, true)).toBe(false);
    expect(skipIntro(12, true)).toBe(false);
  });
  it('depuis la tournée ou la fiche d’un toit, l’écran VS reste', () => {
    expect(skipIntro(0, false)).toBe(false);
  });
});
