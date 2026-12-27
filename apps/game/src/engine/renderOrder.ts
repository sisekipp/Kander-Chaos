import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';
import '@babylonjs/core/Rendering/renderingManager';

/** Große Flächen, die meist verdeckt sind, zuletzt: dann verwirft die Tiefenprüfung ihre teuren Bildpunkte. */
const LATE: [RegExp, number][] = [
  [/^sky/, 5],
  [/^panorama/, 4],
  [/^far/, 3],
  [/^terrain/, 2],
  [/^(roads|water)/, 1],
];

export function drawPriority(name: string): number {
  return LATE.find(([re]) => re.test(name))?.[1] ?? 0;
}

/** Undurchsichtiges in der Reihenfolge nah/klein → Straßen → Gelände → Himmel zeichnen. */
export function useFrontFirstOrder(scene: Scene): void {
  const cache = new WeakMap<object, number>();
  const rank = (s: SubMesh): number => {
    const mesh = s.getMesh();
    let r = cache.get(mesh);
    if (r === undefined) cache.set(mesh, (r = drawPriority(mesh.name)));
    return r;
  };
  scene.setRenderingOrder(0, (a, b) => rank(a) - rank(b));
}
