import type { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { input } from '../player/input.ts';
import type { Clearance } from './clearance.ts';
import { behindAlpha, cameraForwardYaw, chaseAlpha, smoothFactor, zoomForSpeed } from './followMath.ts';

/** Verfolgerabstand beim Autofahren (m). */
export const DRIVE_ZOOM = { min: 6.2, max: 11 };

export type CameraMode = 'walk' | 'chase';

/**
 * Steuert die ArcRotateCamera: zu Fuß frei drehbar per Wischen, beim Fahren hinter dem Fahrzeug
 * (Zoom nach Tempo, schwenkt nach dem Loslassen zurück).
 */
export class CameraRig {
  mode: CameraMode = 'walk';
  private idle = 0;
  private readonly walkRadius = 4.6;
  /** Verfolgerabstand nach Tempo (m); der Hubschrauber nutzt einen größeren Bereich. */
  zoom = { ...DRIVE_ZOOM };

  /** Schulterversatz zu Fuß (m nach rechts): die Figur steht links der Bildmitte. */
  private shoulder = 0.55;

  constructor(
    private readonly camera: ArcRotateCamera,
    /** Hält die Kamera vor Wänden und Gelände; ohne Physik frei. */
    private readonly clearance: Clearance = () => Infinity,
  ) {
    camera.radius = this.walkRadius;
    camera.beta = 1.36;
  }

  /** Blickrichtung der Kamera als Gierwinkel (für kamerarelative Bewegung zu Fuß). */
  get forwardYaw(): number {
    return cameraForwardYaw(this.camera.alpha);
  }

  setMode(mode: CameraMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.idle = 0;
  }

  /** Kamera hinter die Blickrichtung stellen. */
  lookAlong(yaw: number): void {
    this.camera.alpha = behindAlpha(yaw);
  }

  /** Ziel sofort setzen (z. B. nach Teleport), ohne Abstand und Winkel neu zu berechnen. */
  jumpTo(target: Vector3): void {
    this.camera.setTarget(target.clone(), false, false, true);
  }

  update(dtMs: number, target: Vector3, heading: number, speed: number): void {
    const dt = Math.min(dtMs, 100) / 1000;
    const swiping = input.lookDX !== 0 || input.lookDY !== 0;
    this.camera.alpha -= input.lookDX;
    this.camera.beta = Math.min(1.45, Math.max(0.45, this.camera.beta - input.lookDY));
    input.lookDX = 0;
    input.lookDY = 0;
    this.idle = swiping ? 0 : this.idle + dt;
    if (this.mode === 'chase') {
      this.camera.alpha = chaseAlpha(this.camera.alpha, heading, dt, this.idle);
    }
    this.shoulder += ((this.mode === 'walk' ? 0.55 : 0) - this.shoulder) * smoothFactor(4, dt);
    const yaw = this.forwardYaw;
    target.x += Math.cos(yaw) * this.shoulder;
    target.z -= Math.sin(yaw) * this.shoulder;
    const f = smoothFactor(this.mode === 'chase' ? 14 : 12, dt);
    this.camera.setTarget(Vector3.Lerp(this.camera.target, target, f), false, false, true);
    this.updateRadius(dt, speed);
  }

  /** Abstand nach Modus und Tempo; vor Wänden sofort heran, danach sanft zurück. */
  private updateRadius(dt: number, speed: number): void {
    const cam = this.camera;
    const chase = this.mode === 'chase';
    const wish = chase ? zoomForSpeed(speed, this.zoom.min, this.zoom.max) : this.walkRadius;
    const s = Math.sin(cam.beta);
    const out = new Vector3(Math.cos(cam.alpha) * s, Math.cos(cam.beta), Math.sin(cam.alpha) * s);
    const free = this.clearance(cam.target, cam.target.add(out.scale(wish + 0.3)));
    if (free < cam.radius) cam.radius = free;
    else cam.radius += (Math.min(wish, free) - cam.radius) * smoothFactor(chase ? 2 : 4, dt);
  }
}
