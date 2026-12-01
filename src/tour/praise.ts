import { VENUES, type Venue } from './crews';
import type { MatchSummary, Reward, VenueProgress } from './tour';

/** Grands titres de victoire : ils changent d'un match à l'autre. */
export const WIN_TITLES = [
  'Toit conquis',
  'Filet propre',
  'La rue salue',
  'Inarrêtables',
  'Check et mat',
  'Tout en feu',
  'Maîtres du toit',
  'Rien que du filet',
] as const;
export const CROWN_TITLE = 'Roi des toits !';
export const LOSS_TITLE = 'Pas cette fois';

/** Titre de l'écran de fin : varie avec la graine du match et le score. */
export function resultTitle(seed: number, sum: MatchSummary, crowned = false): string {
  if (!sum.won) return LOSS_TITLE;
  if (crowned) return CROWN_TITLE;
  return WIN_TITLES[Math.abs((seed >>> 0) + sum.my * 7 + sum.opp * 3) % WIN_TITLES.length]!;
}

const pl = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Une phrase qui nomme la performance du crew. */
export function performanceLine(sum: MatchSummary): string {
  const t = sum.team;
  const margin = sum.my - sum.opp;
  const score = `${sum.my} à ${sum.opp}`;
  if (sum.opp === 0) return `Blanchis : ${score}, ils n’ont pas marqué un seul panier.`;
  if (t.dunks >= 3) return `${pl(t.dunks, 'dunk', 'dunks')} pour l’emporter ${score} : le cercle tremble encore.`;
  if (t.perfect >= 4) return `${pl(t.perfect, 'relâche parfaite', 'relâches parfaites')} : victoire ${score}, au millimètre.`;
  if (t.longMade >= 3) return `${pl(t.longMade, 'panier', 'paniers')} derrière l’arc pour gagner ${score}.`;
  if (t.blk + t.stl >= 5) return `${pl(t.blk, 'contre', 'contres')} et ${pl(t.stl, 'interception', 'interceptions')} : une défense de fer, ${score}.`;
  if (margin >= 6) return `Victoire ${score}, avec ${margin} points d’avance.`;
  if (margin <= 2) return `Victoire ${score}, arrachée au dernier panier.`;
  return `Victoire ${score} : ${t.fgm} tirs réussis sur ${t.fga}.`;
}

/**
 * Échec court : pourquoi le match est perdu, d'après les chiffres du joueur et de l'adversaire,
 * avec le geste qui aurait changé la donne.
 */
export function lossReason(sum: MatchSummary, opp: { blk: number; stl: number }): string {
  const t = sum.team;
  const gap = sum.opp - sum.my;
  const pct = t.fga > 0 ? t.fgm / t.fga : 0;
  if (t.fga >= 4 && pct < 0.35) return `${t.fgm} tirs réussis sur ${t.fga} : relâchez quand la jauge passe dans le bleu.`;
  if (opp.blk >= 3) return `${pl(opp.blk, 'tir contré', 'tirs contrés')} : éloignez-vous du défenseur avant de tirer.`;
  if (opp.stl >= 3) return `${pl(opp.stl, 'balle volée', 'balles volées')} : passez avant que le défenseur ne colle.`;
  if (t.fga < 4) return `Seulement ${pl(t.fga, 'tir tenté', 'tirs tentés')} : osez tirer avant la fin des 14 secondes.`;
  return `Ils ont atteint ${sum.opp} points les premiers : il vous manquait ${pl(gap, 'point', 'points')}.`;
}

/** Ce qui attend le joueur : affiché en dernier. */
export function nextReward(v: Venue, sum: MatchSummary, r: Reward, prog: VenueProgress): string {
  const next = VENUES[VENUES.indexOf(v) + 1];
  if (!sum.won) return `Revanche en un toucher : ${v.crew} vous attend.`;
  if (r.crowned) return 'La Couronne est à vous : une nouvelle saison, plus dure, vous attend.';
  if (r.canRecruit) return `Recrutez un joueur chez ${v.crew}${r.firstWin && next ? `, puis direction ${next.name}` : ''}.`;
  if (r.firstWin && next) return `Toit suivant débloqué : ${next.name}.`;
  const missing = v.challenges.findIndex((_, i) => !prog.stars[i]);
  if (missing >= 0) return `Prochaine étoile : ${v.challenges[missing]!.label.toLowerCase()}.`;
  return next ? `Trois étoiles ici. Cap sur ${next.name}.` : 'Trois étoiles sur le Sommet : la saison suivante vous attend.';
}
