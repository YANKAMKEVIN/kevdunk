import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]!);
};
/** Couleur posée en transparence sur un fond (alpha composé). */
const over = (fg: Rgb, a: number, bg: Rgb): Rgb => fg.map((v, i) => Math.round(v * a + bg[i]! * (1 - a))) as Rgb;
const DEF: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('textes clairs sur la nuit, y compris sur les panneaux et boutons discrets translucides', () => {
    const night = token('encre');
    for (const fg of ['creme', 'gris', 'or', 'orange', 'cyan'] as const) expect(contrast(token(fg), night), `${fg} sur encre`).toBeGreaterThanOrEqual(4.5);
    for (const bg of ['encre-2', 'encre-3'] as const) expect(contrast(token('creme'), token(bg)), `creme sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('creme'), over(token('creme'), 0.09, night)), 'bouton discret').toBeGreaterThanOrEqual(4.5);
  });
  it('texte sombre sur les boutons pleins : action, tir, passe, turbo, changer, pastilles dorées', () => {
    for (const bg of ['orange', 'cyan', 'magenta', 'creme', 'or'] as const) expect(contrast(token('encre'), token(bg)), `encre sur ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it('fond sombre jamais noir pur, texte clair jamais blanc pur', () => {
    expect(css).not.toMatch(/--encre:\s*#000(000)?\b/i);
    expect(css).not.toMatch(/--creme:\s*#fff(fff)?\b/i);
  });
});

describe('palette : daltonisme (ΔE ≥ 10 entre deux couleurs qui portent une règle)', () => {
  it('jauge de tir : zone parfaite (cyan) contre remplissage (orange)', () => {
    for (const d of DEF) expect(deltaE(simulate(token('cyan'), d), simulate(token('orange'), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('joueur contrôlé en attaque (orange) et en défense (cyan) ; étoile gagnée (or) contre étoile à gagner (gris)', () => {
    for (const d of DEF) {
      expect(deltaE(simulate(token('or'), d), simulate(token('gris'), d)), `or / gris en ${d}`).toBeGreaterThanOrEqual(10);
      expect(deltaE(simulate(token('magenta'), d), simulate(token('or'), d)), `alerte / chrono en ${d}`).toBeGreaterThanOrEqual(10);
    }
  });
  it('jamais la couleur seule : étoile pleine ou creuse, ✓ ou ✗ au verdict, bords de la zone parfaite tracés', () => {
    const tour = readFileSync(new URL('../src/ui/screens/tour.ts', import.meta.url), 'utf8');
    expect(tour).toContain('★');
    expect(tour).toContain('☆');
    const verdict = readFileSync(new URL('../src/ui/screens/verdict.ts', import.meta.url), 'utf8');
    expect(verdict).toContain("sum.won ? '✓' : '✗'");
    const actors = readFileSync(new URL('../src/render/actors.ts', import.meta.url), 'utf8');
    expect(actors).toContain('Bords de la zone parfaite');
  });
});
