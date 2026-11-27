import { VENUES } from './crews';
import { MAX_ROSTER, totalStars, type TourState } from './tour';

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  check: (t: TourState) => boolean;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'premier', name: 'Premier toit', desc: 'Gagner un premier match de tournée.', check: (t) => t.stats.wins >= 1 },
  { id: 'dunk10', name: 'Arceau tordu', desc: 'Réussir 10 dunks en tournée.', check: (t) => t.stats.dunks >= 10 },
  { id: 'long25', name: 'Longue portée', desc: 'Réussir 25 paniers à 2 points.', check: (t) => t.stats.longs >= 25 },
  { id: 'parfait30', name: 'Main d’horloger', desc: 'Réussir 80 relâches parfaites.', check: (t) => t.stats.perfect >= 80 },
  { id: 'mur', name: 'Le Mur', desc: 'Réussir 40 contres.', check: (t) => t.stats.blocks >= 40 },
  { id: 'voleur', name: 'Mains de velours', desc: 'Faire 50 interceptions.', check: (t) => t.stats.steals >= 50 },
  { id: 'mi', name: 'Mi-parcours', desc: 'Battre le crew du Château d’eau.', check: (t) => (t.venues['chateau']?.wins ?? 0) > 0 },
  { id: 'couronne', name: 'Roi des toits', desc: 'Battre La Couronne au Sommet.', check: (t) => t.crowns >= 1 },
  { id: 'saison2', name: 'Encore un tour', desc: 'Commencer une deuxième saison.', check: (t) => t.season >= 2 },
  { id: 'etoiles', name: 'Grand chelem', desc: `Obtenir les ${VENUES.length * 3} étoiles d’une saison.`, check: (t) => totalStars(t) >= VENUES.length * 3 },
  { id: 'effectif', name: 'Crew au complet', desc: `Avoir ${MAX_ROSTER} joueurs dans l’effectif.`, check: (t) => t.roster.length >= MAX_ROSTER },
  { id: 'sniper', name: 'Sniper', desc: 'Marquer 20 points au concours de tirs.', check: (t) => t.contestBest >= 20 },
  { id: 'cent', name: 'Centurion', desc: 'Jouer 100 matchs de tournée.', check: (t) => t.stats.matches >= 100 },
];

/** Débloque les succès atteints ; renvoie ceux qui viennent de l'être. */
export function unlockAchievements(t: TourState): Achievement[] {
  const fresh: Achievement[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!t.achievements.includes(a.id) && a.check(t)) {
      t.achievements.push(a.id);
      fresh.push(a);
    }
  }
  return fresh;
}
