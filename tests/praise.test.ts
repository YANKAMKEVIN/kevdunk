import { describe, expect, it } from 'vitest';
import type { PlayerStats } from '../src/match/types';
import { VENUES } from '../src/tour/crews';
import { CROWN_TITLE, LOSS_TITLE, WIN_TITLES, lossReason, nextReward, performanceLine, resultTitle } from '../src/tour/praise';
import type { MatchSummary, Reward, VenueProgress } from '../src/tour/tour';

const stats = (over: Partial<PlayerStats> = {}): PlayerStats => ({ pts: 11, fga: 12, fgm: 7, reb: 5, ast: 2, stl: 1, blk: 1, dunks: 1, longMade: 1, perfect: 2, ...over });
const sum = (won: boolean, my: number, opp: number, team: Partial<PlayerStats> = {}): MatchSummary => ({ won, my, opp, team: stats(team), mvp: 'kev' });
const reward = (over: Partial<Reward> = {}): Reward => ({ respect: 100, newStars: [], firstWin: false, canRecruit: false, crowned: false, ...over });
const prog = (stars: [boolean, boolean, boolean]): VenueProgress => ({ wins: 1, losses: 0, stars, bestMargin: 4, recruited: true });
const garage = VENUES[0]!;

describe('titres de fin de match', () => {
  it('8 titres de victoire distincts, qui varient d’un match à l’autre', () => {
    expect(new Set(WIN_TITLES).size).toBe(8);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) seen.add(resultTitle(seed * 7919, sum(true, 11, seed % 9)));
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });
  it('la couronne et la défaite ont leur propre titre', () => {
    expect(resultTitle(3, sum(true, 21, 15), true)).toBe(CROWN_TITLE);
    expect(resultTitle(3, sum(false, 8, 11))).toBe(LOSS_TITLE);
  });
});

describe('la phrase nomme la performance', () => {
  it('blanchissage, dunks, relâches parfaites, tirs lointains, défense, écart, fin serrée', () => {
    expect(performanceLine(sum(true, 11, 0))).toContain('Blanchis');
    expect(performanceLine(sum(true, 11, 5, { dunks: 4 }))).toBe('4 dunks pour l’emporter 11 à 5 : le cercle tremble encore.');
    expect(performanceLine(sum(true, 11, 5, { perfect: 5 }))).toContain('5 relâches parfaites');
    expect(performanceLine(sum(true, 11, 5, { longMade: 3 }))).toContain('3 paniers derrière l’arc');
    expect(performanceLine(sum(true, 11, 5, { blk: 3, stl: 2 }))).toContain('défense de fer');
    expect(performanceLine(sum(true, 11, 4))).toContain('7 points d’avance');
    expect(performanceLine(sum(true, 11, 10))).toContain('arrachée');
    expect(performanceLine(sum(true, 11, 7))).toBe('Victoire 11 à 7 : 7 tirs réussis sur 12.');
  });
});

describe('la défaite dit pourquoi, en une phrase', () => {
  it('tirs ratés, contres, vols, trop peu de tirs, sinon l’écart', () => {
    expect(lossReason(sum(false, 4, 11, { fga: 15, fgm: 3 }), { blk: 0, stl: 0 })).toContain('relâchez quand la jauge passe dans le bleu');
    expect(lossReason(sum(false, 8, 11), { blk: 4, stl: 0 })).toContain('4 tirs contrés');
    expect(lossReason(sum(false, 8, 11), { blk: 0, stl: 3 })).toContain('3 balles volées');
    expect(lossReason(sum(false, 2, 11, { fga: 2, fgm: 2 }), { blk: 0, stl: 0 })).toContain('osez tirer');
    expect(lossReason(sum(false, 9, 11), { blk: 1, stl: 1 })).toBe('Ils ont atteint 11 points les premiers : il vous manquait 2 points.');
  });
});

describe('la suite, affichée en dernier', () => {
  it('revanche, couronne, recrutement, toit débloqué, prochaine étoile, cap suivant', () => {
    expect(nextReward(garage, sum(false, 8, 11), reward(), prog([false, false, false]))).toBe('Revanche en un toucher : Les Mécanos vous attend.');
    expect(nextReward(VENUES[7]!, sum(true, 21, 15), reward({ crowned: true }), prog([true, false, false]))).toContain('Couronne');
    expect(nextReward(garage, sum(true, 11, 5), reward({ canRecruit: true, firstWin: true }), prog([true, true, false]))).toBe(`Recrutez un joueur chez Les Mécanos, puis direction ${VENUES[1]!.name}.`);
    expect(nextReward(garage, sum(true, 11, 5), reward({ firstWin: true }), prog([true, true, false]))).toBe(`Toit suivant débloqué : ${VENUES[1]!.name}.`);
    expect(nextReward(garage, sum(true, 11, 5), reward(), prog([true, true, false]))).toBe('Prochaine étoile : réussir 2 dunks.');
    expect(nextReward(garage, sum(true, 11, 5), reward(), prog([true, true, true]))).toContain('Cap sur');
  });
});
