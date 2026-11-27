import { drawBackdrop } from '../render/backdrop';
import type { Venue } from '../tour/crews';

import manifest from './art-manifest.json';

/**
 * Illustrations peintes livrées dans public/art (JPEG). Seules celles listées
 * dans le manifeste (écrit par art/integrer.sh) sont chargées : aucune requête
 * vers un fichier absent.
 */
export const ART_FILES: readonly string[] = manifest as string[];

const cache = new Map<string, HTMLImageElement>();

export const hasArt = (name: string): boolean => ART_FILES.includes(name);

export function artUrl(name: string): string | null {
  return hasArt(name) ? `${import.meta.env.BASE_URL}art/${name}.jpg` : null;
}

/** Image préchargée (ou null si l'illustration n'existe pas). */
export function artImage(name: string): HTMLImageElement | null {
  const url = artUrl(name);
  if (!url) return null;
  let img = cache.get(name);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    cache.set(name, img);
  }
  return img;
}

/** Style CSS de fond : illustration si disponible, sinon dégradé de repli. */
export function artBg(name: string, fallback: string): string {
  const url = artUrl(name);
  return url ? `background-image:linear-gradient(180deg,rgba(20,18,26,0) 40%,rgba(20,18,26,.92)),url('${url}')` : `background-image:${fallback}`;
}

const thumbs = new Map<string, string>();

/** Vignette du décor procédural d'un toit (repli quand l'illustration manque). */
export function venueThumb(v: Venue, w = 640, h = 360): string {
  const hit = thumbs.get(v.id);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (!g) return '';
  drawBackdrop(g, v, w, h * 0.82);
  const floor = g.createLinearGradient(0, h * 0.82, 0, h);
  floor.addColorStop(0, '#3a3443');
  floor.addColorStop(1, '#14121a');
  g.fillStyle = floor;
  g.fillRect(0, h * 0.82, w, h * 0.18);
  const url = cv.toDataURL('image/jpeg', 0.82);
  thumbs.set(v.id, url);
  return url;
}

/** Fond d'un toit : illustration peinte si présente, sinon vignette procédurale. */
export function venueBg(v: Venue): string {
  const url = artUrl(v.id) ?? venueThumb(v);
  return `background-image:linear-gradient(180deg,rgba(20,18,26,0) 35%,rgba(20,18,26,.9)),url('${url}')`;
}
