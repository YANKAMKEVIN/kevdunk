import type { PlayerDef, TeamColors } from '../match/types';
import { drawPlayer } from '../render/actors';
import { emptyStats } from '../match/setup';
import type { Camera } from '../render/projection';

const cache = new Map<string, string>();

/**
 * Portrait d'un joueur dessiné avec le même moteur que le terrain
 * (cohérence visuelle), mis en cache en data-URL.
 */
export function avatar(def: PlayerDef, colors: TeamColors, size = 160): string {
  const key = `${def.id}:${colors.primary}:${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const g = cv.getContext('2d');
  if (!g) return '';
  const grad = g.createRadialGradient(size / 2, size * 0.35, size * 0.1, size / 2, size / 2, size * 0.75);
  grad.addColorStop(0, colors.primary + 'aa');
  grad.addColorStop(1, '#14121a');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const cam: Camera = { x: 0, y: 2.2, z: def.look.height * 0.74, pitch: 0, focal: size * 3.1, cx: size / 2, cy: size * 0.62, width: size, height: size };
  drawPlayer(
    g,
    cam,
    { idx: 0, team: 0, def, pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, z: 0, vz: 0, facing: Math.PI / 2, action: 'idle', actionT: 0, meter: -1, turbo: 1, stealCd: 0, streak: 0, fireT: 0, stats: emptyStats() },
    { colors, controlled: false, humanTeam: false, holder: false, time: 0, neon: '#29d3ff' },
  );
  const url = cv.toDataURL('image/png');
  cache.set(key, url);
  return url;
}
