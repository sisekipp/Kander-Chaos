import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { ModelRegistry } from '../../assets/ModelRegistry.ts';
import type { VatInfo } from '../../assets/manifest.ts';
import { createVertexColorMaterial } from '../../engine/procedural/PartKit.ts';
import { mulberry32 } from '../../world/gen/vegetationGen.ts';
import { MAIN_STREET_LENGTH, alongMainStreet, distToMainStreet } from '../../world/probe/area.ts';
import { loadVatFigure, type VatFigure } from '../vatFigure.ts';
import { flying, stepWalker, type WalkerState } from './walkerSim.ts';

const PER_MODEL = 3;
/** Abstand der Hauswände von der Straßenachse (m). */
const WALL = 5.1;
/** Gehwegmitte ab Straßenachse (m): halbe Fahrbahn 2,75 + halber Gehweg. */
const LANE = 3.7;
/** Ab diesem Abstand der Spielfigur zur Hauptstraße ruht das Straßenleben (m). */
const ACTIVE_DIST = 160;

interface Group {
  fig: VatFigure;
  vat: VatInfo;
  walkers: WalkerState[];
  matrices: Float32Array;
  settings: Float32Array;
  toLocal: Matrix;
  toWorld: Matrix;
}

export interface StreetActors {
  foot: Vector3 | null;
  car: Vector3 | null;
  /** Geschwindigkeit des gefahrenen Autos (m/s). */
  carVelocity: Vector3;
}

/** Boden unter den Passanten: Gelände und Straßenbelag. */
export interface Ground {
  heightAt(x: number, z: number): number | null;
  surfaceLift(x: number, z: number): number;
}

/** Passanten auf den Gehwegen der Hauptstraße: je Figurmodell ein Mesh mit Thin Instances (8 Draw Calls). */
export class StreetWalkers {
  private readonly groups: Group[] = [];
  private readonly root: TransformNode;
  private readonly material: StandardMaterial;
  private readonly rand = mulberry32(2024);
  private time = 0;
  private readonly turns = new WeakMap<WalkerState, number>();
  private disposed = false;

  constructor(
    scene: Scene,
    registry: ModelRegistry,
    private readonly ground: Ground,
  ) {
    this.root = new TransformNode('street-walkers', scene);
    this.material = createVertexColorMaterial(scene, 'walker-mat');
    this.material.specularColor.set(0.04, 0.04, 0.04);
    const ids = registry.ids.filter((id) => registry.entry(id).kind === 'npc' && registry.entry(id).vat);
    for (const id of ids)
      loadVatFigure(scene, registry, id, this.root, this.material)
        .then((fig) => (this.disposed ? this.free(fig) : this.addGroup(fig, registry.entry(id).vat!)))
        .catch((e) => console.warn(`Passant ${id} fehlt`, e));
  }

  /** Zahl der Passanten (für Tests und Debug). */
  get count(): number {
    return this.groups.reduce((n, g) => n + g.walkers.length, 0);
  }

  private addGroup(fig: VatFigure, vat: VatInfo): void {
    const r = this.rand;
    const walkers = Array.from({ length: PER_MODEL }, (): WalkerState => {
      const side = r() < 0.5 ? 1 : -1;
      return {
        s: r() * MAIN_STREET_LENGTH,
        dir: r() < 0.5 ? 1 : -1,
        off: side * (LANE + (r() - 0.5) * 0.9),
        speed: 1.15 + r() * 0.3,
        dx: 0,
        dz: 0,
        h: 0,
        vx: 0,
        vz: 0,
        vh: 0,
        spin: 0,
        clip: 'walk',
        left: 5 + r() * 25,
      };
    });
    const toWorld = fig.mesh.computeWorldMatrix(true).clone();
    const g: Group = {
      fig,
      vat,
      walkers,
      matrices: new Float32Array(PER_MODEL * 16),
      settings: new Float32Array(PER_MODEL * 4),
      toWorld,
      toLocal: Matrix.Invert(toWorld),
    };
    walkers.forEach((_, i) => this.startClip(g, i, r()));
    fig.mesh.thinInstanceSetBuffer('matrix', g.matrices, 16, false);
    fig.mesh.thinInstanceSetBuffer('bakedVertexAnimationSettingsInstanced', g.settings, 4, false);
    this.groups.push(g);
  }

  /** Clip ab seinem ersten Bild starten (die Texturzeit läuft für alle gemeinsam), `phase` 0 … 1 versetzt. */
  private startClip(g: Group, i: number, phase = 0): void {
    const w = g.walkers[i];
    const c = g.vat.clips[w.clip] ?? g.vat.clips.walk;
    const len = c.to - c.from + 1;
    const offset = (((phase * len - this.time * g.vat.fps) % len) + len) % len;
    g.settings.set([c.from, c.to, offset, g.vat.fps], i * 4);
  }

  update(dtMs: number, a: StreetActors): void {
    const at = a.car ?? a.foot;
    const active = !!at && distToMainStreet(at.x, at.z) < ACTIVE_DIST;
    this.root.setEnabled(active);
    if (!active) return;
    const dt = Math.min(dtMs, 100) / 1000;
    this.time += dt;
    const cv = a.carVelocity,
      speed = Math.hypot(cv.x, cv.z);
    for (const g of this.groups) {
      g.fig.manager.time = this.time;
      let changed = false;
      g.walkers.forEach((w, i) => {
        const line = alongMainStreet(w.s, w.off);
        this.keepInStreet(w, line.yaw);
        const p = { x: line.x + w.dx, z: line.z + w.dz };
        const dist = (v: Vector3 | null) => (v ? Math.hypot(v.x - p.x, v.z - p.z) : Infinity);
        const near = { player: dist(a.foot), car: dist(a.car), carSpeed: a.car ? speed : 0, carVx: cv.x, carVz: cv.z };
        if (stepWalker(w, dt, near, MAIN_STREET_LENGTH, this.rand)) {
          this.startClip(g, i);
          changed = true;
        } else if (w.clip === 'fallover' && w.left < 1.7 && !flying(w)) {
          // Liegen bleiben: letztes Bild halten (0 fps; gleiche Bildnummern ergäben im Shader eine Division durch 0)
          const last = g.vat.clips.fallover?.to ?? 1;
          g.settings.set([last - 1, last, 1, 0], i * 4);
          changed = true;
        }
        const y = (this.ground.heightAt(p.x, p.z) ?? -1000) + this.ground.surfaceLift(p.x, p.z) + w.h;
        const back = w.clip === 'walk' && (w.dx !== 0 || w.dz !== 0);
        const yaw = back ? Math.atan2(-w.dx, -w.dz) : line.yaw + (w.dir > 0 ? 0 : Math.PI) + this.turn(w, dt);
        const place = Matrix.Compose(
          Vector3.OneReadOnly,
          Quaternion.RotationYawPitchRoll(yaw, 0, 0),
          new Vector3(p.x, y, p.z),
        );
        // Lage im Raum des Meshes: glTF-Wurzel (Spiegelung) herausrechnen
        g.toWorld
          .multiply(place)
          .multiply(g.toLocal)
          .copyToArray(g.matrices, i * 16);
      });
      g.fig.mesh.thinInstanceBufferUpdated('matrix');
      if (changed) g.fig.mesh.thinInstanceBufferUpdated('bakedVertexAnimationSettingsInstanced');
    }
  }

  /** Drehung durch den Aufprall; bleibt liegen bestehen und ist nach dem Aufstehen vergessen. */
  private turn(w: WalkerState, dt: number): number {
    const t = w.clip === 'fallover' ? (this.turns.get(w) ?? 0) + w.spin * dt : 0;
    this.turns.set(w, t);
    return t;
  }

  /** Häuserzeilen halten Geworfene auf: seitlich höchstens bis zur Hauswand, dort abprallen. */
  private keepInStreet(w: WalkerState, yaw: number): void {
    const rx = Math.cos(yaw),
      rz = -Math.sin(yaw);
    const side = w.off + w.dx * rx + w.dz * rz;
    const over = Math.abs(side) - WALL;
    if (over <= 0) return;
    const sign = Math.sign(side);
    w.dx -= rx * over * sign;
    w.dz -= rz * over * sign;
    const vn = w.vx * rx + w.vz * rz;
    if (vn * sign > 0) {
      w.vx -= rx * vn * 1.4;
      w.vz -= rz * vn * 1.4;
    }
  }

  private free(f: VatFigure): void {
    f.manager.dispose(false);
    f.texture.dispose();
    f.mesh.dispose();
  }

  dispose(): void {
    this.disposed = true;
    for (const g of this.groups) this.free(g.fig);
    this.root.dispose(false, false);
    this.material.dispose();
  }
}
