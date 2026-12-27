import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { LIGHTING_SAMPLERS, LIGHTING_UNIFORMS } from '../shaders/lighting.glsl.ts';
import { BUILDING_FRAGMENT, BUILDING_VERTEX } from './buildingShader.ts';

/** Gebäudematerial (detail 1 = Ring 0 mit Fassadenmustern, 0 = vereinfacht). */
export function createBuildingMaterial(scene: Scene, name: string, detail: number): ShaderMaterial {
  const m = new ShaderMaterial(
    name,
    scene,
    { vertexSource: BUILDING_VERTEX, fragmentSource: BUILDING_FRAGMENT },
    {
      attributes: ['position', 'normal', 'color', 'uv', 'uv2'],
      uniforms: ['world', 'view', 'viewProjection', 'detail', 'cameraPosition', ...LIGHTING_UNIFORMS],
      samplers: ['texPlaster', 'texRoof', 'texWood', ...LIGHTING_SAMPLERS],
    },
  );
  m.setFloat('detail', detail);
  return m;
}
