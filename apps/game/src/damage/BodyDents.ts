import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { VehicleModel } from '../vehicles/models/types.ts';
import { applyDent, dentDepth } from './dent.ts';

interface Panel {
  mesh: Mesh;
  rest: Float32Array;
  pos: Float32Array;
  normals: Float32Array;
}

const RADIUS = 0.85;

/** Verformt die Karosserie eines Fahrzeugs an der Trefferstelle. Die Geometrie wird erst beim ersten Treffer kopiert. */
export class BodyDents {
  private panels: Panel[] | null = null;

  constructor(private readonly model: VehicleModel) {}

  hit(at: Vector3, kmh: number): void {
    const depth = dentDepth(kmh);
    if (depth <= 0.01) return;
    this.panels ??= this.collect();
    const push = this.model.root.getAbsolutePosition().subtract(at);
    push.y *= 0.35;
    if (push.lengthSquared() < 1e-4) return;
    push.normalize();
    for (const p of this.panels) {
      if (p.mesh.isDisposed()) continue;
      const inv = Matrix.Invert(p.mesh.computeWorldMatrix(true));
      const a = Vector3.TransformCoordinates(at, inv),
        d = Vector3.TransformNormal(push, inv).normalize();
      const moved = applyDent(p.pos, p.rest, {
        at: [a.x, a.y, a.z],
        dir: [d.x, d.y, d.z],
        depth,
        radius: RADIUS,
      });
      if (moved) this.upload(p, moved);
    }
  }

  private collect(): Panel[] {
    const wheels = new Set(this.model.wheels.flatMap((w) => w.getChildMeshes(false)));
    const out: Panel[] = [];
    for (const m of this.model.root.getChildMeshes(false) as Mesh[]) {
      if (wheels.has(m) || m.getTotalVertices() === 0) continue;
      m.makeGeometryUnique();
      const pos = m.getVerticesData(VertexBuffer.PositionKind),
        nor = m.getVerticesData(VertexBuffer.NormalKind);
      if (!pos || !nor) continue;
      const p = { mesh: m, rest: new Float32Array(pos), pos: new Float32Array(pos), normals: new Float32Array(nor) };
      m.setVerticesData(VertexBuffer.PositionKind, p.pos, true);
      m.setVerticesData(VertexBuffer.NormalKind, p.normals, true);
      out.push(p);
    }
    return out;
  }

  /** Neue Lage und – nur für bewegte Punkte – neue Normalen, damit das Licht die Beule zeigt. */
  private upload(p: Panel, moved: Uint8Array): void {
    const fresh = new Float32Array(p.normals.length);
    VertexData.ComputeNormals(p.pos, p.mesh.getIndices(), fresh);
    for (let v = 0; v < moved.length; v++) {
      if (!moved[v]) continue;
      const i = v * 3;
      // Drehsinn der Dreiecke kann zur gespeicherten Normale gespiegelt sein (glTF): Außenseite beibehalten
      const dot = fresh[i] * p.normals[i] + fresh[i + 1] * p.normals[i + 1] + fresh[i + 2] * p.normals[i + 2];
      const s = dot < 0 ? -1 : 1;
      for (let k = 0; k < 3; k++) p.normals[i + k] = fresh[i + k] * s;
    }
    p.mesh.updateVerticesData(VertexBuffer.PositionKind, p.pos);
    p.mesh.updateVerticesData(VertexBuffer.NormalKind, p.normals);
  }
}
