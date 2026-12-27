import { useEffect, useRef } from 'react';
import { getWorld } from '../../world/worldInstance.ts';

const SIZE = 184;
/** Sichtbarer Radius (m) zu Fuß; beim Fahren zoomt die Karte heraus. */
const WALK_RADIUS = 55;
const DRIVE_RADIUS = 95;

/** Minikarte unten links: dreht sich mit der Kamera, Pfeil = Spielfigur bzw. Auto, Punkte = Fahrzeuge, „N“ wandert am Rand mit. */
export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = SIZE * dpr;
    let radius = WALK_RADIUS;
    const draw = () => {
      const w = getWorld();
      if (!w) return;
      const { x, z } = w.player.position;
      const view = w.player.rig.forwardYaw;
      radius += ((w.player.vehicle ? DRIVE_RADIUS : WALK_RADIUS) - radius) * 0.12;
      const half = SIZE / 2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#3b4438';
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.save();
      ctx.translate(half, half);
      ctx.rotate(-view);
      ctx.scale(half / radius, half / radius);
      w.map.draw(ctx, x, z, radius * 1.5);
      ctx.fillStyle = '#8fc3e0'; // benutzbare Fahrzeuge
      const dot = (3.2 * radius) / half;
      for (const v of w.vehicles?.all() ?? []) {
        if (v.wrecked || v === w.player.vehicle) continue;
        ctx.beginPath();
        ctx.arc(v.position.x - x, -(v.position.z - z), dot, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      drawArrow(ctx, half, w.player.heading - view);
      const n = [Math.sin(-view), -Math.cos(-view)];
      const edge = (half - 13) / Math.max(Math.abs(n[0]), Math.abs(n[1]));
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText('N', half + n[0] * edge, half + n[1] * edge);
    };
    const t = window.setInterval(draw, 66);
    return () => window.clearInterval(t);
  }, []);

  return <canvas ref={ref} className="minimap" style={{ width: SIZE, height: SIZE }} aria-label="Minikarte" />;
}

function drawArrow(ctx: CanvasRenderingContext2D, at: number, angle: number): void {
  ctx.save();
  ctx.translate(at, at);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(7, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#15181a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}
