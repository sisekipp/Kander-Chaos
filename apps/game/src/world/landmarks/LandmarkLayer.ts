import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Material } from '@babylonjs/core/Materials/material';
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody';
import { PhysicsShapeMesh } from '@babylonjs/core/Physics/v2/physicsShape';
import { PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import type { Scene } from '@babylonjs/core/scene';
import type { ModelRegistry } from '../../assets/ModelRegistry.ts';
import type { BuiltTile } from '../protocol.ts';
import type { TileLayer } from '../tiles/layers.ts';
import type { TileState } from '../tiles/TileState.ts';
import { groundFor, landmarkModelId, rotationY, tileOfLandmark, type LandmarkInfo } from './placement.ts';

/** Ab dieser Höhe (m) ragt ein Bau in den Flugraum ohne volle Detailstufe: Kollision auch in Ring 1. */
const TOWER_HEIGHT = 60;

/**
 * Wahrzeichen in Ring-0- und Ring-1-Kacheln (Design D7), damit sie auch im Flug zu sehen sind: Modell aus der
 * Registry an Grundrissmitte, Längsachse und Fußpunkt aus dem DGM; der Worker lässt das generierte Gebäude dort
 * aus. Kollision als statisches Mesh in Weltlage nur in Ring 0.
 */
export class LandmarkLayer implements TileLayer {
  readonly name = 'landmarks';
  private readonly byTile = new Map<string, LandmarkInfo[]>();
  /** Platzierte Wahrzeichen (für Tests und Debug): ID -> Wurzelknoten. */
  readonly placed = new Map<string, TransformNode>();

  constructor(
    private readonly scene: Scene,
    private readonly registry: ModelRegistry,
    landmarks: LandmarkInfo[],
    tileSize: number,
    private readonly physics: boolean,
    /** Gemeinsames Material aller Wahrzeichen (gehört `WorldMaterials`). */
    private readonly material: Material,
  ) {
    for (const l of landmarks) {
      const key = tileOfLandmark(l, tileSize);
      const list = this.byTile.get(key) ?? [];
      list.push(l);
      this.byTile.set(key, list);
    }
  }

  /** Wahrzeichen mit Modell im Kern oder in der Region (Regionsmodelle werden bei Bedarf nachgeladen). */
  static usable(landmarks: LandmarkInfo[], registry: ModelRegistry | null): LandmarkInfo[] {
    return registry ? landmarks.filter((l) => registry.knows(landmarkModelId(l))) : [];
  }

  /**
   * Gebäude-IDs, die der Worker in dieser Kachel weglässt: nur Wahrzeichen, deren Modell schon geladen ist.
   * Fehlt ein Regionsmodell (noch unterwegs, offline), bleibt das generierte Gebäude stehen.
   */
  skipFor(tileId: string): number[] {
    const out: number[] = [];
    for (const l of this.byTile.get(tileId) ?? [])
      if (l.buildingId !== null && this.registry.isLoaded(landmarkModelId(l))) out.push(l.buildingId);
    return out;
  }

  /** Meldet, welche Kachel neu gebaut werden muss, sobald ihr Regionsmodell eingetroffen ist. */
  watchRemote(refresh: (tileId: string) => void): () => void {
    return this.registry.onReady((id) => {
      for (const [tid, list] of this.byTile) if (list.some((l) => landmarkModelId(l) === id)) refresh(tid);
    });
  }

  upload(tile: TileState, b: BuiltTile): (() => void)[] {
    const list = this.byTile.get(tile.id) ?? [];
    // Ring 2: Regionsmodelle schon vorausladen, damit sie in Ring 1 bereitstehen
    if (b.ring > 1) {
      for (const l of list) this.registry.ensure(landmarkModelId(l), 1000);
      return [];
    }
    return list
      .filter((l) => this.registry.ensure(landmarkModelId(l), 0))
      .map((l) => () => this.place(tile, l, b.ring === 0 || l.height >= TOWER_HEIGHT));
  }

  private place(tile: TileState, l: LandmarkInfo, near: boolean): void {
    // Fußpunkt aus den Daten (gleich in allen Ringen, kein Springen beim Ringwechsel); sonst Höhenraster (Ring 0)
    const ground = l.ground ?? groundFor(l, (x, z) => tile.heightAt(x, z));
    if (ground === null) return;
    const root = new TransformNode(`landmark-${l.id}`, this.scene);
    root.position.set(l.x, ground, l.z);
    root.rotation.y = rotationY(l);
    const inst = this.registry.instantiate(landmarkModelId(l), `landmark-${l.id}`);
    for (const n of inst.rootNodes) n.parent = root;
    const meshes = root.getChildMeshes(false) as Mesh[];
    for (const m of meshes) {
      m.material = this.material;
      m.isPickable = false;
      m.hasVertexAlpha = false; // RGBA-Farben ohne echtes Alpha: nicht in den Transparenz-Durchgang
      m.receiveShadows = true;
    }
    root.computeWorldMatrix(true);
    for (const m of meshes) {
      m.computeWorldMatrix(true);
      m.freezeWorldMatrix();
    }
    const collider = this.physics && near ? this.addCollider(l, meshes) : null;
    this.placed.set(l.id, root);
    tile.onDispose(() => {
      if (this.placed.get(l.id) === root) this.placed.delete(l.id); // beim Ringwechsel steht kurz eine neue Kopie
      collider?.();
      root.dispose(false, false);
    });
  }

  /** Statische Mesh-Kollision: Geometrie in Weltlage gebacken (Spiegelung des glTF-Wurzelknotens eingerechnet). */
  private addCollider(l: LandmarkInfo, meshes: Mesh[]): () => void {
    const parts = meshes
      .filter((m) => m.getTotalVertices() > 0)
      .map((m) => {
        const vd = VertexData.ExtractFromMesh(m, true, true);
        vd.transform(m.getWorldMatrix());
        return vd;
      });
    const merged = parts.length > 1 ? parts[0].merge(parts.slice(1), true) : parts[0];
    const mesh = new Mesh(`landmark-col-${l.id}`, this.scene);
    merged.applyToMesh(mesh, false);
    mesh.isVisible = false;
    mesh.isPickable = false;
    const node = new TransformNode(`landmark-colnode-${l.id}`, this.scene);
    const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, this.scene);
    body.shape = new PhysicsShapeMesh(mesh, this.scene);
    return () => {
      body.shape?.dispose();
      body.dispose();
      node.dispose();
      mesh.dispose();
    };
  }

  dispose(): void {
    this.placed.clear();
  }
}
