import type { TileMapData } from './tileMap.ts';

/** Bildpunkte je Meter im Kartenbild einer Kachel. */
export const MAP_SCALE = 1.6;

function trace(ctx: CanvasRenderingContext2D, p: Float32Array, size: number): void {
  ctx.beginPath();
  for (let i = 0; i < p.length; i += 2) {
    if (i === 0) ctx.moveTo(p[0], size - p[1]);
    else ctx.lineTo(p[i], size - p[i + 1]);
  }
}

/** Zeichnet eine Kachel als dunkle Straßenkarte (Norden oben): Flächen, Wasser, Häuser, Wege, Straßen. */
export function paintTile(data: TileMapData, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * MAP_SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(canvas.width / size, canvas.height / size);
  ctx.fillStyle = '#3b4438';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#4f7186';
  for (const w of data.water) {
    trace(ctx, w, size);
    ctx.fill();
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const path of [true, false]) {
    ctx.strokeStyle = path ? '#6d7268' : '#c9c8c0';
    for (const r of data.roads) {
      if (r.path !== path) continue;
      ctx.lineWidth = path ? 1.6 : Math.max(5, r.width * 1.25);
      trace(ctx, r.points, size);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#5b5f5a';
  for (const b of data.buildings) {
    trace(ctx, b, size);
    ctx.fill();
  }
  return canvas;
}
