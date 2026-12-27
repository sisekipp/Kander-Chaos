import { Constants } from '@babylonjs/core/Engines/constants';
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { reflectedColor } from './reflection.ts';

const SIZE = 64;
/** Blickrichtung je Würfelseite (+x, −x, +y, −y, +z, −z) für Bildpunkt (u, v) in −1 … 1. */
const FACES: ((u: number, v: number) => [number, number, number])[] = [
  (u, v) => [1, -v, -u],
  (u, v) => [-1, -v, u],
  (u, v) => [u, 1, v],
  (u, v) => [u, -1, -v],
  (u, v) => [u, -v, 1],
  (u, v) => [-u, -v, -1],
];

interface Shared {
  env: RawCubeTexture;
  /** Reifen, Felgen, Lichter, Innenraum: feste Vertex-Farben. */
  fixed: StandardMaterial;
  glass: StandardMaterial;
}
const cache = new WeakMap<Scene, Shared>();

/** Umgebungsbild (Himmel, Sonne, Häuserzeile, Asphalt) und gemeinsame Materialien – einmal je Szene. */
export function sharedCarMaterials(scene: Scene): Shared {
  const hit = cache.get(scene);
  if (hit) return hit;
  const data = FACES.map((dir) => {
    const px = new Uint8Array(SIZE * SIZE * 4);
    for (let j = 0; j < SIZE; j++)
      for (let i = 0; i < SIZE; i++) {
        const c = reflectedColor(dir((2 * (i + 0.5)) / SIZE - 1, (2 * (j + 0.5)) / SIZE - 1));
        px.set([...c.map((v) => Math.min(255, Math.round(v * 255))), 255], (j * SIZE + i) * 4);
      }
    return px;
  });
  const env = new RawCubeTexture(
    scene,
    data,
    SIZE,
    Constants.TEXTUREFORMAT_RGBA,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
    true,
  );
  const fixed = new StandardMaterial('car-fixed', scene);
  fixed.specularColor = new Color3(0.2, 0.2, 0.2);
  const glass = new StandardMaterial('car-glass', scene);
  glass.diffuseColor = new Color3(0.05, 0.06, 0.065);
  glass.specularColor = new Color3(0.9, 0.85, 0.75);
  glass.specularPower = 180;
  glass.alpha = 0.72;
  addReflection(glass, env, 0.9, 0.25);
  const shared = { env, fixed, glass };
  cache.set(scene, shared);
  scene.onDisposeObservable.addOnce(() => cache.delete(scene));
  return shared;
}

/** Spiegelung, die bei flachem Blickwinkel stärker wird (Fresnel). */
function addReflection(m: StandardMaterial, env: RawCubeTexture, level: number, bias: number): void {
  m.reflectionTexture = env;
  const f = new FresnelParameters();
  f.leftColor = new Color3(level, level, level);
  f.rightColor = new Color3(level * bias, level * bias, level * bias);
  f.power = 2.2;
  f.bias = 0.04;
  m.reflectionFresnelParameters = f;
}

/** Autolack: eigene Farbe je Fahrzeug (Vertex-Farben), Klarlack mit Himmelsspiegelung. */
export function createPaintMaterial(scene: Scene, name: string): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.White();
  m.specularColor = new Color3(0.6, 0.56, 0.48);
  m.specularPower = 90;
  addReflection(m, sharedCarMaterials(scene).env, 0.5, 0.2);
  return m;
}
