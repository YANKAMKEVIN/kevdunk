import type { Input, PlayerDef, Ratings, TeamDef } from '../src/match/types';

export const flat = (v: number): Ratings => ({ speed: v, shot: v, long: v, dunk: v, defense: v, handle: v, pass: v, rebound: v });

export function player(id: string, r: number | Ratings, height = 1.9): PlayerDef {
  return {
    id,
    name: id,
    nick: id,
    number: 1,
    ratings: typeof r === 'number' ? flat(r) : r,
    look: { skin: '#a5673f', hair: 'ras', hairColor: '#111', height, headband: false, shoes: '#fff' },
  };
}

export function team(id: string, r: number, ai = r): TeamDef {
  return { id, name: id, colors: { primary: '#ff6b1a', secondary: '#111', accent: '#fff' }, players: [player(`${id}1`, r), player(`${id}2`, r), player(`${id}3`, r)], ai };
}

export const input = (over: Partial<Input> = {}): Input => ({ moveX: 0, moveY: 0, turbo: false, shoot: false, pass: false, swap: false, ...over });
