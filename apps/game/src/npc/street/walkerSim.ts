/** Verhalten der Passanten (reine Rechnung): gehen, grüßen, von Autos durch die Luft fliegen und wieder aufstehen. */
export type WalkerClip = 'walk' | 'wave' | 'idle' | 'fallover' | 'getup';

export interface WalkerState {
  /** Weg entlang der Straßenachse (m) und Richtung. */
  s: number;
  dir: 1 | -1;
  /** Seitlicher Abstand zur Achse (m, + = rechts der Achsrichtung). */
  off: number;
  speed: number;
  clip: WalkerClip;
  /** Wurf nach einem Treffer: Versatz zur Gehlinie (m, Welt), Höhe, Geschwindigkeit und Drehung. */
  dx: number;
  dz: number;
  h: number;
  vx: number;
  vz: number;
  vh: number;
  spin: number;
  /** Restzeit des aktuellen Zustands (s); beim Gehen bis zur nächsten Pause. */
  left: number;
}

export interface Surroundings {
  /** Abstand zur Spielfigur zu Fuß bzw. zum gefahrenen Auto (m) und dessen Tempo (m/s). */
  player: number;
  car: number;
  carSpeed: number;
  carVx?: number;
  carVz?: number;
}

const FALL_TIME = 2.6;
const GRAVITY = 9.81;
/** Bremsung beim Rutschen über den Boden (m/s²). */
const SLIDE = 8;
/** Tempo, mit dem jemand zur Gehlinie zurückgeht (m/s). */
const RETURN_SPEED = 1.1;
const GETUP_TIME = 1;

/** Ein Zeitschritt; `length` = Länge der Achse, `rand` = Zufall 0 … 1. Ändert `w` und meldet einen Clip-Wechsel. */
export function stepWalker(
  w: WalkerState,
  dt: number,
  near: Surroundings,
  length: number,
  rand: () => number,
): boolean {
  const before = w.clip;
  if (w.clip !== 'fallover' && w.clip !== 'getup' && near.car < 1.9 && near.carSpeed > 2.5) {
    w.clip = 'fallover';
    w.left = FALL_TIME;
    // Leichter Körper gegen schweres Auto: ein guter Teil des Autotempos, dazu ein Stoß nach oben
    const k = Math.min(0.72, 10 / near.carSpeed);
    w.vx = (near.carVx ?? 0) * k;
    w.vz = (near.carVz ?? 0) * k;
    w.vh = Math.min(4.5, 1 + near.carSpeed * 0.28);
    w.spin = (rand() - 0.5) * near.carSpeed * 0.7;
    return true;
  }
  if (w.clip === 'fallover' && flying(w)) {
    tumble(w, dt);
    return false;
  }
  w.left -= dt;
  switch (w.clip) {
    case 'fallover':
      if (w.left <= 0) [w.clip, w.left] = ['getup', GETUP_TIME];
      break;
    case 'getup':
    case 'wave':
    case 'idle':
      if (w.left <= 0) [w.clip, w.left] = ['walk', 6 + rand() * 14];
      break;
    case 'walk':
      if (near.player < 1.1) [w.clip, w.left] = ['wave', 2.5];
      else if (w.left <= 0) [w.clip, w.left] = ['idle', 2 + rand() * 4];
      else if (w.dx !== 0 || w.dz !== 0) walkBack(w, dt);
      else {
        w.s += w.dir * w.speed * dt;
        if (w.s > length || w.s < 0) {
          w.s = Math.min(length, Math.max(0, w.s));
          w.dir = w.dir === 1 ? -1 : 1;
        }
      }
  }
  return w.clip !== before;
}

export const flying = (w: WalkerState): boolean => w.h > 0 || w.vh > 0 || Math.hypot(w.vx, w.vz) > 0.05;

/** Flug, Aufprall mit kleinem Hüpfer und Ausrutschen. */
function tumble(w: WalkerState, dt: number): void {
  w.dx += w.vx * dt;
  w.dz += w.vz * dt;
  w.vh -= GRAVITY * dt;
  w.h += w.vh * dt;
  if (w.h > 0) return;
  w.h = 0;
  w.vh = w.vh < -2 ? -w.vh * 0.28 : 0;
  const v = Math.hypot(w.vx, w.vz);
  const k = v > 0 ? Math.max(0, v - SLIDE * dt) / v : 0;
  w.vx *= k;
  w.vz *= k;
  w.spin *= k;
}

function walkBack(w: WalkerState, dt: number): void {
  const d = Math.hypot(w.dx, w.dz);
  const k = Math.max(0, d - RETURN_SPEED * dt) / d;
  w.dx *= k;
  w.dz *= k;
}
