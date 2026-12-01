import type { MatchState } from '../../match/types';
import { lossReason, performanceLine, resultTitle } from '../../tour/praise';
import type { MatchSummary } from '../../tour/tour';
import { esc } from '../dom';

/** Feuille de match (repliée : l'écran de fin reste court). */
export function statTable(s: MatchState): string {
  const rows = s.players
    .map((p) => `<tr class="${p.team === 0 ? 'mine' : ''}"><td>${esc(p.def.nick)}</td><td>${p.stats.pts}</td><td>${p.stats.fgm}/${p.stats.fga}</td><td>${p.stats.reb}</td><td>${p.stats.ast}</td><td>${p.stats.stl}</td><td>${p.stats.blk}</td></tr>`)
    .join('');
  return `<table class="stats"><thead><tr><th></th><th>Pts</th><th>Tirs</th><th>Reb</th><th>PD</th><th>Int</th><th>Ctr</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export const sheet = (s: MatchState, i: number): string =>
  `<details class="panel sheet enter" style="--i:${i}"><summary class="sheet__toggle">Feuille de match</summary>${statTable(s)}</details>`;

/** Statistiques cumulées de l'adversaire (pour expliquer une défaite). */
function oppStats(s: MatchState, side: number): { blk: number; stl: number } {
  return s.players.filter((p) => p.team !== side).reduce((a, p) => ({ blk: a.blk + p.stats.blk, stl: a.stl + p.stats.stl }), { blk: 0, stl: 0 });
}

/**
 * En-tête de l'écran de fin : verdict (mot stable, avec symbole), grand titre qui varie,
 * score, puis la phrase qui nomme la performance ou explique la défaite. Les éléments
 * arrivent en file (--i × 0,3 s) ; la suite s'affiche en dernier, après ce bloc.
 */
export function verdictHead(s: MatchState, sum: MatchSummary, where: string, crowned = false): string {
  const word = sum.won ? 'VICTOIRE' : 'DÉFAITE';
  const line = sum.won ? performanceLine(sum) : lossReason(sum, oppStats(s, 0));
  return `<div class="result__head">
      <div class="result__verdict enter" style="--i:0" data-testid="verdict"><i aria-hidden="true">${sum.won ? '✓' : '✗'}</i> ${word}</div>
      <h1 class="result__title enter" style="--i:1" data-testid="result-title">${esc(resultTitle(s.cfg.seed, sum, crowned))}</h1>
      <div class="result__score enter" style="--i:2" data-testid="final-score">${sum.my} – ${sum.opp}</div>
      <div class="muted enter" style="--i:2">${esc(where)}</div>
      <p class="result__line enter" style="--i:3" data-testid="result-line">${esc(line)}</p>
    </div>`;
}

/** Prochaine récompense, toujours le dernier élément à apparaître. */
export const nextLine = (text: string, i: number): string =>
  `<p class="result__next enter" style="--i:${i}" data-testid="result-next"><b aria-hidden="true">➜</b> ${esc(text)}</p>`;
