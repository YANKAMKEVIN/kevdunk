import type { HairStyle, Look, PlayerDef, Ratings, TeamColors } from '../match/types';

/** Un toit de la tournée : lieu, crew résident, objectifs. */
export interface Venue {
  id: string;
  name: string;
  place: string;
  blurb: string;
  crew: string;
  colors: TeamColors;
  /** Ambiance du décor procédural (ciel, néons). */
  sky: [string, string, string];
  neon: string;
  target: number;
  /** Niveau de base du crew (1 – 10), avant le bonus de saison. */
  level: number;
  challenges: readonly Challenge[];
  roster: readonly PlayerDef[];
}

export type ChallengeKind = 'win' | 'margin' | 'longs' | 'dunks' | 'blocks' | 'steals' | 'perfect' | 'shutout';

export interface Challenge {
  kind: ChallengeKind;
  value: number;
  label: string;
}

const SKINS = ['#f1c9a5', '#e0ac85', '#c68a5e', '#a5673f', '#7d4a2b', '#5a3420', '#3f2416'];
const HAIRS = ['#1a1110', '#2b1a12', '#5a3a22', '#a8612b', '#d9b26a', '#e8e1d6', '#ff2e88', '#29d3ff'];

function look(skin: number, hair: HairStyle, hairColor: number, height: number, headband = false, shoes = '#f4e9d8'): Look {
  return { skin: SKINS[skin] ?? '#a5673f', hair, hairColor: HAIRS[hairColor] ?? '#1a1110', height, headband, shoes };
}

function r(speed: number, shot: number, long: number, dunk: number, defense: number, handle: number, pass: number, rebound: number): Ratings {
  return { speed, shot, long, dunk, defense, handle, pass, rebound };
}

const P = (id: string, name: string, nick: string, number: number, ratings: Ratings, lk: Look): PlayerDef => ({ id, name, nick, number, ratings, look: lk });

/** Le crew de départ du joueur : trois gamins du quartier. */
export const STARTERS: readonly PlayerDef[] = [
  P('kev', 'Kevin Ndiaye', 'Kev', 7, r(6, 5, 4, 5, 4, 5, 5, 4), look(5, 'ras', 0, 1.88, true, '#ff6b1a')),
  P('lina', 'Lina Moreau', 'Flash', 3, r(7, 4, 5, 2, 4, 6, 6, 3), look(2, 'queue', 1, 1.76, false, '#29d3ff')),
  P('bastos', 'Bastien Kouassi', 'Bastos', 21, r(3, 4, 2, 6, 5, 3, 3, 6), look(4, 'afro', 0, 2.01, false, '#ff2e88')),
];

const C = (kind: ChallengeKind, value: number, label: string): Challenge => ({ kind, value, label });

export const VENUES: readonly Venue[] = [
  {
    id: 'garage', name: 'Le Garage', place: 'Toit du parking Saint-Roch', crew: 'Les Mécanos',
    blurb: 'Bitume brûlant, voitures garées en bord de terrain. Ici, on apprend à sortir la balle.',
    colors: { primary: '#d4a017', secondary: '#2b2b2b', accent: '#f4e9d8' },
    sky: ['#ff9a3c', '#c2456a', '#2a1838'], neon: '#ffb347', target: 11, level: 1,
    challenges: [C('win', 0, 'Gagner le match'), C('margin', 4, 'Gagner de 4 points ou plus'), C('dunks', 2, 'Réussir 2 dunks')],
    roster: [
      P('clef', 'Yanis Ferrand', 'Clé-de-12', 12, r(4, 4, 3, 4, 4, 4, 3, 5), look(1, 'ras', 1, 1.85)),
      P('pneu', 'Moussa Diarra', 'Pneu', 33, r(3, 3, 2, 5, 5, 2, 3, 6), look(5, 'chauve', 0, 2.0)),
      P('jante', 'Clara Petit', 'Jante', 8, r(6, 5, 4, 2, 3, 5, 5, 3), look(0, 'chignon', 3, 1.74)),
    ],
  },
  {
    id: 'laverie', name: 'La Laverie', place: 'Au-dessus du lavomatic de la rue Haute', crew: 'Les Essoreurs',
    blurb: 'Vapeur des bouches d’aération, linge qui sèche au-dessus du cercle. Ça glisse.',
    colors: { primary: '#29d3ff', secondary: '#f4e9d8', accent: '#1b3a5c' },
    sky: ['#7a5cff', '#3a2a7a', '#141032'], neon: '#29d3ff', target: 11, level: 2,
    challenges: [C('win', 0, 'Gagner le match'), C('longs', 2, 'Réussir 2 paniers à 2 points'), C('steals', 2, 'Faire 2 interceptions')],
    roster: [
      P('mousse', 'Inès Benali', 'Mousse', 4, r(7, 5, 5, 2, 4, 6, 6, 3), look(2, 'boucles', 1, 1.72)),
      P('tambour', 'Hugo Lefèvre', 'Tambour', 15, r(4, 5, 3, 4, 5, 4, 4, 5), look(0, 'crete', 4, 1.9)),
      P('javel', 'Sékou Traoré', 'Javel', 0, r(5, 4, 4, 5, 5, 4, 3, 5), look(6, 'ras', 0, 1.96, true)),
    ],
  },
  {
    id: 'marche', name: 'Le Marché de nuit', place: 'Toit des halles, quartier des lanternes', crew: 'Les Lanternes',
    blurb: 'Fumée des stands, lampions et foule bruyante. Les Lanternes font tourner la balle.',
    colors: { primary: '#ff2e88', secondary: '#ffd166', accent: '#3a0f2a' },
    sky: ['#ff6b6b', '#8a2a5c', '#1d0f24'], neon: '#ff2e88', target: 15, level: 3,
    challenges: [C('win', 0, 'Gagner le match'), C('margin', 5, 'Gagner de 5 points ou plus'), C('perfect', 4, 'Réussir 4 relâches parfaites')],
    roster: [
      P('wok', 'Minh Tran', 'Wok', 9, r(7, 6, 5, 3, 4, 7, 7, 3), look(1, 'ras', 0, 1.78)),
      P('piment', 'Aya Koné', 'Piment', 11, r(6, 6, 6, 3, 5, 5, 5, 4), look(4, 'tresses', 0, 1.8)),
      P('lampion', 'Théo Garnier', 'Lampion', 30, r(4, 5, 3, 6, 5, 3, 4, 6), look(0, 'boucles', 3, 2.02)),
    ],
  },
  {
    id: 'chateau', name: 'Le Château d’eau', place: 'Toit de la cité des Tilleuls', crew: 'Les Réservoirs',
    blurb: 'Sous la vieille citerne en bois, au clair de lune. Les Réservoirs défendent dur.',
    colors: { primary: '#4cc38a', secondary: '#0f2a22', accent: '#e8f5ee' },
    sky: ['#3a6a8a', '#1b3150', '#0a1222'], neon: '#7cf0c0', target: 15, level: 4,
    challenges: [C('win', 0, 'Gagner le match'), C('blocks', 2, 'Réussir 2 contres'), C('longs', 3, 'Réussir 3 paniers à 2 points')],
    roster: [
      P('vanne', 'Karim Haddad', 'La Vanne', 2, r(6, 5, 5, 4, 7, 5, 5, 4), look(2, 'ras', 0, 1.86)),
      P('citerne', 'Omar Sylla', 'Citerne', 44, r(3, 4, 2, 7, 7, 3, 3, 8), look(6, 'chauve', 0, 2.08, true)),
      P('goutte', 'Léa Fontaine', 'Goutte', 5, r(7, 6, 6, 2, 6, 6, 6, 3), look(0, 'queue', 4, 1.75)),
    ],
  },
  {
    id: 'triage', name: 'La Gare de triage', place: 'Toit de la gare aux marchandises', crew: 'Les Aiguilleurs',
    blurb: 'Bitume mouillé, wagons en contrebas, signaux rouges. Ils jouent vite, très vite.',
    colors: { primary: '#ff4d3d', secondary: '#1c1c24', accent: '#ffd6a0' },
    sky: ['#5a3a6a', '#2a1a3a', '#0c0a16'], neon: '#ff4d3d', target: 15, level: 5,
    challenges: [C('win', 0, 'Gagner le match'), C('margin', 6, 'Gagner de 6 points ou plus'), C('steals', 3, 'Faire 3 interceptions')],
    roster: [
      P('rail', 'Nora Blanc', 'Rail', 1, r(9, 6, 6, 3, 5, 8, 7, 3), look(1, 'crete', 6, 1.74)),
      P('wagon', 'Ibrahim Camara', 'Wagon', 25, r(5, 5, 4, 7, 6, 4, 4, 7), look(5, 'tresses', 0, 1.98)),
      P('signal', 'Paul Mercier', 'Signal', 17, r(7, 7, 6, 4, 5, 6, 5, 4), look(0, 'ras', 3, 1.88)),
    ],
  },
  {
    id: 'port', name: 'Le Port', place: 'Sur les conteneurs du quai 9', crew: 'Les Dockers',
    blurb: 'Un terrain posé sur des conteneurs, sous les grues. Les Dockers sont des murs.',
    colors: { primary: '#2f6bff', secondary: '#f2a541', accent: '#0b1a3a' },
    sky: ['#2a5a8a', '#14284a', '#060c1a'], neon: '#5ab0ff', target: 15, level: 6,
    challenges: [C('win', 0, 'Gagner le match'), C('dunks', 3, 'Réussir 3 dunks'), C('blocks', 3, 'Réussir 3 contres')],
    roster: [
      P('grue', 'Bakary Cissé', 'La Grue', 50, r(4, 5, 3, 8, 8, 3, 4, 9), look(6, 'ras', 0, 2.1)),
      P('ancre', 'Sofia Marques', 'Ancre', 6, r(7, 7, 7, 3, 6, 7, 7, 4), look(1, 'boucles', 0, 1.77)),
      P('cargo', 'Victor Lambert', 'Cargo', 34, r(5, 6, 5, 7, 7, 4, 4, 7), look(0, 'afro', 3, 1.97)),
    ],
  },
  {
    id: 'radio', name: 'La Tour Radio', place: 'Au pied de l’antenne de la colline', crew: 'Les Ondes',
    blurb: 'Le vent, l’orage au loin, l’antenne qui clignote. Les Ondes tirent de loin.',
    colors: { primary: '#b45cff', secondary: '#f4e9d8', accent: '#22103a' },
    sky: ['#4a2a7a', '#22143e', '#0a0616'], neon: '#c58cff', target: 21, level: 7,
    challenges: [C('win', 0, 'Gagner le match'), C('margin', 6, 'Gagner de 6 points ou plus'), C('longs', 5, 'Réussir 5 paniers à 2 points')],
    roster: [
      P('frequence', 'Julie Roux', 'Fréquence', 10, r(8, 7, 8, 3, 6, 7, 7, 3), look(0, 'queue', 6, 1.78)),
      P('antenne', 'Mamadou Ba', 'Antenne', 41, r(5, 6, 6, 8, 8, 4, 5, 8), look(5, 'ras', 0, 2.06, true)),
      P('larsen', 'Adam Benoit', 'Larsen', 23, r(7, 7, 7, 5, 6, 8, 7, 4), look(2, 'crete', 7, 1.86)),
    ],
  },
  {
    id: 'sommet', name: 'Le Sommet', place: 'Toit de la tour Éclipse, 312 mètres', crew: 'La Couronne',
    blurb: 'Au-dessus des nuages, sous les projecteurs. Battez La Couronne pour régner sur les toits.',
    colors: { primary: '#ffcf4a', secondary: '#14121a', accent: '#fff4d6' },
    sky: ['#1a1a4a', '#0c0c28', '#030310'], neon: '#ffcf4a', target: 21, level: 8,
    challenges: [C('win', 0, 'Gagner le match'), C('margin', 8, 'Gagner de 8 points ou plus'), C('perfect', 8, 'Réussir 8 relâches parfaites')],
    roster: [
      P('reine', 'Maëlle Okafor', 'La Reine', 1, r(9, 9, 8, 5, 8, 9, 9, 5), look(4, 'tresses', 1, 1.84, true, '#ffcf4a')),
      P('sceptre', 'Dylan Moreau', 'Sceptre', 32, r(7, 8, 7, 9, 8, 6, 6, 8), look(3, 'ras', 0, 2.03, false, '#ffcf4a')),
      P('joyau', 'Elias Nguyen', 'Joyau', 13, r(9, 8, 9, 4, 7, 9, 8, 4), look(1, 'boucles', 4, 1.82, false, '#ffcf4a')),
    ],
  },
];

export const venueById = (id: string): Venue | undefined => VENUES.find((v) => v.id === id);

export const ALL_PLAYERS: readonly PlayerDef[] = [...STARTERS, ...VENUES.flatMap((v) => v.roster)];

export const playerById = (id: string): PlayerDef | undefined => ALL_PLAYERS.find((p) => p.id === id);

export const PLAYER_COLORS: TeamColors = { primary: '#ff6b1a', secondary: '#14121a', accent: '#f4e9d8' };
