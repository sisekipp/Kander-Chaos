import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import type { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import type { Scene } from '@babylonjs/core/scene';
import { GROUP } from '../vehicles/physics/collisionGroups.ts';

/** Freier Abstand (m) vom Blickziel zur Kamera; `Infinity`, wenn nichts im Weg ist. */
export type Clearance = (from: Vector3, to: Vector3) => number;

const MARGIN = 0.25;
const MIN = 0.9;

/** Prüft per Strahl gegen Häuser und Gelände, damit die Kamera nicht in Wände gerät. */
export function physicsClearance(scene: Scene): Clearance {
  const hit = new PhysicsRaycastResult();
  return (from, to) => {
    const engine = scene.getPhysicsEngine() as PhysicsEngine | null;
    if (!engine) return Infinity;
    engine.raycastToRef(from, to, hit, { collideWith: GROUP.WORLD });
    return hit.hasHit ? Math.max(MIN, hit.hitDistance - MARGIN) : Infinity;
  };
}
