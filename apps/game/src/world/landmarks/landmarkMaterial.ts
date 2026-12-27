import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { LIGHTING_GLSL, LIGHTING_SAMPLERS, LIGHTING_UNIFORMS } from '../shaders/lighting.glsl.ts';
import { NOISE_TEX_GLSL } from '../shaders/noise.glsl.ts';
import { WORLD_MATRIX_GLSL } from '../shaders/worldMatrix.glsl.ts';

const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
uniform mat4 view;
uniform mat4 viewProjection;
${WORLD_MATRIX_GLSL}
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorldPos;
varying float vDepth;
void main(void) {
  mat4 w = kcWorld();
  vec4 wp = w * vec4(position, 1.0);
  gl_Position = viewProjection * wp;
  vNormal = normalize(mat3(w) * normal);
  vColor = color.rgb;
  vWorldPos = wp.xyz;
  vDepth = (view * wp).z;
}`;

/**
 * Wahrzeichen-Modelle (nur Vertex-Farben): Oberfläche aus Farbe und Neigung – geneigte Flächen in Dachfarbe
 * bekommen Ziegel, dunkelblaue und schwarze Flächen spiegeln als Glas, der Rest ist Putz mit Schmutz und Regenfahnen.
 */
const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorldPos;
varying float vDepth;
uniform vec3 cameraPosition;
uniform sampler2D texPlaster;
uniform sampler2D texRoof;
${LIGHTING_GLSL}
${NOISE_TEX_GLSL}
void main(void) {
  vec3 gn = normalize(vNormal);
  vec3 n = gn;
  vec3 t = normalize(vec3(-n.z, 0.0, n.x) + vec3(1e-4, 0.0, 0.0));
  vec3 b = normalize(cross(t, n));
  if (b.y < 0.0) b = -b;
  float lum = dot(vColor, vec3(0.333));
  vec3 col = vColor * mix(1.0, 0.8, smoothstep(0.6, 0.95, lum)); // fast weiße Flächen auf Putzhelligkeit
  // Kräftige Modellfarben (Sandstein, Ziegel) an die gedämpfte Umgebung angleichen
  col = mix(vec3(dot(col, vec3(0.333))), col, 0.58) * 0.9;
  float sh = kcShadow(vWorldPos, gn);
  bool glass = abs(n.y) < 0.3 && (lum < 0.1 || (lum < 0.42 && vColor.b > vColor.r * 1.12));
  vec3 lit;
  if (glass) {
    vec3 v = normalize(cameraPosition - vWorldPos);
    float f = 0.14 + 0.7 * pow(1.0 - max(dot(v, n), 0.0), 3.0);
    lit = mix(vec3(0.07, 0.07, 0.08), kcSky(reflect(-v, n)), f) * (0.62 + 0.38 * sh);
  } else {
    vec2 m = vec2(dot(vWorldPos, t), dot(vWorldPos, b));
    if (n.y > 0.25 && n.y < 0.97 && lum < 0.55) {
      vec3 r = texture2D(texRoof, m / 2.0).xyz;
      col *= r.x * 2.2 * (0.78 + 0.4 * kcFbm2(vWorldPos.xz * 0.6));
      n = kcBump(n, t, b, r, 0.8);
    } else {
      vec3 p = texture2D(texPlaster, (abs(n.y) > 0.7 ? vWorldPos.xz : m) / 2.0).xyz;
      col *= p.x * 2.0 * (0.86 + 0.24 * kcFbm2(vec2(m.x * 0.5, m.y * 0.16)));
      if (abs(n.y) < 0.3) col *= 1.0 - 0.16 * smoothstep(0.5, 0.8, kcNoise(vec2(m.x * 2.6, m.y * 0.12)));
      n = kcBump(n, t, b, p, 0.5);
    }
    lit = col * kcLit(n, sh);
  }
  gl_FragColor = vec4(kcFinish(lit, vDepth), 1.0);
}`;

export function createLandmarkMaterial(scene: Scene): ShaderMaterial {
  return new ShaderMaterial(
    'landmarks',
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ['position', 'normal', 'color'],
      uniforms: ['world', 'view', 'viewProjection', 'cameraPosition', ...LIGHTING_UNIFORMS],
      samplers: ['texPlaster', 'texRoof', ...LIGHTING_SAMPLERS],
    },
  );
}
