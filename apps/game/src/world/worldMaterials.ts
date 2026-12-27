import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Matrix, Vector2, Vector4 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { createBuildingMaterial } from './buildings/buildingMaterial.ts';
import { loadSurfaceTextures } from './shaders/surfaceTextures.ts';
import { createLeafMaterial } from './vegetation/leafMaterial.ts';
import type { SunShadow } from './shadow/SunShadow.ts';
import { createLandmarkMaterial } from './landmarks/landmarkMaterial.ts';
import { createTerrainMaterial } from './terrain/terrainMaterial.ts';
import { createRoadMaterial } from './roads/roadMaterial.ts';
import { createWaterMaterial } from './water/waterMaterial.ts';

/**
 * Alle Materialien der Welt an einer Stelle (die Materialien selbst liegen in ihren Feature-Ordnern).
 * Alle nutzen den gemeinsamen Licht-Baustein; nach dem Aufbau eingefroren (kein Neuprüfen je Bild).
 */
export interface WorldMaterials {
  terrain: ShaderMaterial;
  terrainSimple: ShaderMaterial;
  roads: ShaderMaterial;
  buildings: ShaderMaterial;
  buildingsSimple: ShaderMaterial;
  /** Ein Material für alle Baumformen (Farben aus Vertex- und Instanzfarben). */
  trees: ShaderMaterial;
  water: ShaderMaterial;
  landmarks: ShaderMaterial;
  /** Zeit für bewegte Materialien (Wasser), je Bild. */
  setTime(seconds: number): void;
  /** Nebelbereich setzen (nur bei Änderung, z. B. Qualitätswechsel). */
  setFog(fogStart: number, fogEnd: number): void;
  /** Schattenkarte der Sonne in alle Welt-Materialien geben (null = Schatten aus), je Bild. */
  setShadow(s: SunShadow | null): void;
  setAnisotropy(level: number): void;
  dispose(): void;
}

const NO_SHADOW = new Vector4(0, 1, 1, 0);
const IDENTITY = Matrix.Identity();

export function createWorldMaterials(scene: Scene): WorldMaterials {
  const tex = loadSurfaceTextures(scene);
  const terrain = createTerrainMaterial(scene, 'terrain', 1);
  const terrainSimple = createTerrainMaterial(scene, 'terrain-simple', 0);
  const roads = createRoadMaterial(scene);
  const buildings = createBuildingMaterial(scene, 'buildings', 1);
  const buildingsSimple = createBuildingMaterial(scene, 'buildings-simple', 0);
  const trees = createLeafMaterial(scene, tex.leaves);
  const water = createWaterMaterial(scene);
  const landmarks = createLandmarkMaterial(scene);
  const all = [terrain, terrainSimple, roads, buildings, buildingsSimple, trees, water, landmarks];
  for (const m of [terrain, terrainSimple]) m.setTexture('texGrass', tex.grass).setTexture('texCobble', tex.cobble);
  roads.setTexture('texAsphalt', tex.asphalt).setTexture('texCobble', tex.cobble).setTexture('texSlab', tex.plaster);
  landmarks.setTexture('texPlaster', tex.plaster).setTexture('texRoof', tex.rooftile);
  for (const m of [buildings, buildingsSimple])
    m.setTexture('texPlaster', tex.plaster).setTexture('texRoof', tex.rooftile).setTexture('texWood', tex.wood);
  const setShadow = (s: SunShadow | null) => {
    for (const m of all) {
      m.setTexture('shadowMap', s?.map ?? tex.white);
      m.setMatrix('shadowMatrix', s?.matrix ?? IDENTITY);
      m.setVector4('shadowInfo', s?.info ?? NO_SHADOW);
    }
  };
  setShadow(null);
  for (const m of all) m.setTexture('texNoise', tex.noise);
  let fogKey = '';
  const setFog = (fogStart: number, fogEnd: number) => {
    const key = `${fogStart}/${fogEnd}`;
    if (key === fogKey) return;
    fogKey = key;
    const v = new Vector2(fogStart, fogEnd);
    for (const m of all) m.setVector2('fogRange', v);
  };
  setFog(scene.fogStart, scene.fogEnd);
  for (const m of all) m.freeze();
  return {
    terrain,
    terrainSimple,
    roads,
    buildings,
    buildingsSimple,
    trees,
    water,
    landmarks,
    setTime: (t) => water.setFloat('time', t % 1000),
    setFog,
    setShadow,
    setAnisotropy: (level) => tex.setAnisotropy(level),
    dispose() {
      for (const m of all) m.dispose();
      tex.dispose();
    },
  };
}
