import type { Input, MatchEvent, MatchState } from './types';

/**
 * Premier geste guidé, une règle à la fois, appris en jouant :
 * d'abord se déplacer (main fantôme sur le joystick), puis, la première fois que
 * le joueur tient la balle, tirer (main sur le bouton Tir : maintenir, relâcher dans le bleu).
 * L'avancée est gardée dans la sauvegarde : une étape faite ne revient jamais.
 */
export type GuideStage = 0 | 1 | 2;
export const GUIDE_DONE: GuideStage = 2;

export type GuideStep = 'bouger' | 'tirer' | null;

/** Ce qu'il faut désigner maintenant, ou rien. */
export function guideStep(s: MatchState, stage: GuideStage): GuideStep {
  const human = s.cfg.humanTeam;
  if (stage >= GUIDE_DONE || human === null || s.autopilot || s.phase !== 'live') return null;
  if (stage === 0) return 'bouger';
  const held = s.ball.state.kind === 'held' && s.ball.state.holder === s.controlled;
  return held && s.possession === human && !s.needsClear ? 'tirer' : null;
}

/** Seuil d'un vrai déplacement au joystick ou au clavier. */
const MOVE = 0.3;

/** Étape atteinte après cette image : un déplacement valide « bouger », un tir du joueur valide tout. */
export function guideAdvance(s: MatchState, stage: GuideStage, input: Input, events: readonly MatchEvent[]): GuideStage {
  if (stage >= GUIDE_DONE || s.cfg.humanTeam === null || s.autopilot) return stage;
  if (events.some((e) => e.type === 'shot' && e.player === s.controlled && e.team === s.cfg.humanTeam)) return GUIDE_DONE;
  if (stage === 0 && Math.hypot(input.moveX, input.moveY) >= MOVE) return 1;
  return stage;
}

/** Main fantôme (index tendu vers le haut), dessinée dans une boîte de 64 × 64. */
export const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';

/** Consigne affichée avec la main, au doigt ou au clavier. */
export function guideText(step: Exclude<GuideStep, null>, touch: boolean): string {
  if (step === 'bouger') return touch ? 'Glissez le pouce pour bouger' : 'Flèches ou ZQSD pour bouger';
  return touch ? 'Maintenez Tir, relâchez dans le bleu' : 'Maintenez K, relâchez dans le bleu';
}
