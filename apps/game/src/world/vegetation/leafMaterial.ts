import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import { LIGHTING_GLSL, LIGHTING_SAMPLERS, LIGHTING_UNIFORMS } from '../shaders/lighting.glsl.ts';
import { WORLD_MATRIX_GLSL } from '../shaders/worldMatrix.glsl.ts';

const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
#ifdef INSTANCESCOLOR
attribute vec4 instanceColor;
#endif
uniform mat4 view;
uniform mat4 viewProjection;
${WORLD_MATRIX_GLSL}
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vUV;
varying vec3 vWorldPos;
varying float vDepth;
void main(void) {
  mat4 w = kcWorld();
  vec4 wp = w * vec4(position, 1.0);
  gl_Position = viewProjection * wp;
  vNormal = normalize(mat3(w) * normal);
  vColor = color.rgb;
#ifdef INSTANCESCOLOR
  vColor *= instanceColor.rgb;
#endif
  vUV = uv;
  vWorldPos = wp.xyz;
  vDepth = (view * wp).z;
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vUV;
varying vec3 vWorldPos;
varying float vDepth;
uniform sampler2D texLeaves;
${LIGHTING_GLSL}
void main(void) {
  vec3 col = vColor;
  float leaf = step(-0.5, vUV.x); // Stamm: uv.x = -1
  vec3 n = normalize(vNormal);
  float back = 0.0;
  if (leaf > 0.5) {
    vec4 t = texture2D(texLeaves, vUV);
    // Kleine Mip-Stufen verlieren Deckung: Schwelle mit der Entfernung senken
    if (t.a < mix(0.45, 0.16, clamp(vDepth / 140.0, 0.0, 1.0))) discard;
    col *= t.rgb * 2.2;
    back = max(0.0, dot(n, KC_SUN_DIR)) * 0.35; // Licht scheint durch die Blätter
  }
  float sh = kcShadow(vWorldPos, n);
  vec3 lit = col * (kcLit(n, mix(sh, 1.0, 0.25 * leaf)) + KC_SUN_COLOR * vec3(0.9, 1.0, 0.4) * back * sh);
  gl_FragColor = vec4(kcFinish(lit, vDepth), 1.0);
}`;

/** Bäume: Stamm und Blattkarten mit Alpha-Test in einem Material (ein Draw Call je Baumart und Kachel). */
export function createLeafMaterial(scene: Scene, leaves: Texture): ShaderMaterial {
  const m = new ShaderMaterial(
    'trees',
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ['position', 'normal', 'color', 'uv'],
      uniforms: ['world', 'view', 'viewProjection', ...LIGHTING_UNIFORMS],
      samplers: ['texLeaves', ...LIGHTING_SAMPLERS],
      needAlphaTesting: true,
    },
  );
  m.setTexture('texLeaves', leaves);
  m.backFaceCulling = false;
  // Der Schattengenerator nutzt sonst volle Kartenflächen: Blattform auch in der Schattenkarte
  m.getAlphaTestTexture = () => leaves;
  return m;
}
