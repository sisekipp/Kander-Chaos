import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import { mulberry32 } from '../gen/vegetationGen.ts';
import { NOISE_SIZE } from './noise.glsl.ts';
import { BASE_URL } from '../../engine/assets.ts';

/** Eigene Oberflächentexturen (`tools/asset-pipeline/textures/surfaces.py`): R = Helligkeit, G/B = Normale. */
export interface SurfaceTextures {
  plaster: Texture;
  asphalt: Texture;
  cobble: Texture;
  rooftile: Texture;
  grass: Texture;
  wood: Texture;
  /** RGBA: links Laubbüschel, rechts Tannenzweig. */
  leaves: Texture;
  /** 1×1 weiß: Platzhalter für die Schattenkarte, solange Schatten aus sind. */
  white: RawTexture;
  /** Zufallswerte für das Rauschen in den Shadern. */
  noise: RawTexture;
  setAnisotropy(level: number): void;
  dispose(): void;
}

export function loadSurfaceTextures(scene: Scene): SurfaceTextures {
  const load = (name: string): Texture => {
    const t = new Texture(`${BASE_URL}textures/${name}.webp`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
    t.anisotropicFilteringLevel = 1;
    return t;
  };
  const leaves = load('leaves');
  leaves.hasAlpha = true;
  leaves.wrapU = leaves.wrapV = Texture.CLAMP_ADDRESSMODE;
  const white = new RawTexture(
    new Uint8Array([255, 255, 255, 255]),
    1,
    1,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    Texture.NEAREST_SAMPLINGMODE,
  );
  const t = {
    plaster: load('plaster'),
    asphalt: load('asphalt'),
    cobble: load('cobble'),
    rooftile: load('rooftile'),
    grass: load('grass'),
    wood: load('wood'),
    leaves,
    white,
    noise: createNoiseTexture(scene),
  };
  return {
    ...t,
    setAnisotropy: (level) => {
      for (const x of [t.asphalt, t.cobble]) x.anisotropicFilteringLevel = level;
      for (const x of [t.plaster, t.rooftile, t.grass, t.wood]) x.anisotropicFilteringLevel = Math.min(4, level);
    },
    dispose: () => {
      for (const x of Object.values(t)) x.dispose();
    },
  };
}

function createNoiseTexture(scene: Scene): RawTexture {
  const rand = mulberry32(7);
  const px = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4).map((_, i) => (i % 4 === 3 ? 255 : Math.floor(rand() * 256)));
  const t = new RawTexture(
    px,
    NOISE_SIZE,
    NOISE_SIZE,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}
