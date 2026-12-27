import { BakedVertexAnimationManager } from '@babylonjs/core/BakedVertexAnimation/bakedVertexAnimationManager';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Material } from '@babylonjs/core/Materials/material';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { ModelRegistry } from '../assets/ModelRegistry.ts';

const BASE_URL = import.meta.env.BASE_URL;

export interface VatFigure {
  mesh: Mesh;
  texture: RawTexture;
  manager: BakedVertexAnimationManager;
}

/** Lädt eine NPC-Figur mit gebackener Animationstextur (VAT) als ein Mesh für Thin Instances unter `root`. */
export async function loadVatFigure(
  scene: Scene,
  registry: ModelRegistry,
  id: string,
  root: TransformNode,
  material: Material,
): Promise<VatFigure> {
  const vat = registry.entry(id).vat!;
  const res = await fetch(`${BASE_URL}models/${vat.file}`);
  if (!res.ok) throw new Error(`Animationstextur ${vat.file} fehlt (HTTP ${res.status})`);
  const texture = new RawTexture(
    new Uint16Array(await res.arrayBuffer()),
    vat.width,
    vat.height,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    Constants.TEXTURE_NEAREST_SAMPLINGMODE,
    Constants.TEXTURETYPE_HALF_FLOAT,
  );
  const manager = new BakedVertexAnimationManager(scene);
  manager.texture = texture;
  const inst = registry.instantiate(id, `npc-${id}`);
  for (const n of inst.rootNodes) n.parent = root;
  const mesh = inst.rootNodes
    .flatMap((n) => n.getChildMeshes(false))
    .find((m) => m.getTotalVertices() > 0 && m.skeleton) as Mesh | undefined;
  if (!mesh) throw new Error(`NPC ${id}: kein Mesh mit Skelett`);
  mesh.material?.dispose();
  mesh.material = material;
  mesh.hasVertexAlpha = false;
  mesh.isPickable = false;
  mesh.receiveShadows = true;
  mesh.bakedVertexAnimationManager = manager;
  mesh.alwaysSelectAsActiveMesh = true;
  return { mesh, texture, manager };
}
