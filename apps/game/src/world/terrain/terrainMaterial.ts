import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { LIGHTING_GLSL, LIGHTING_SAMPLERS, LIGHTING_UNIFORMS } from '../shaders/lighting.glsl.ts';
import { NOISE_TEX_GLSL } from '../shaders/noise.glsl.ts';

const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
attribute vec2 uv2;
uniform mat4 world;
uniform mat4 view;
uniform mat4 viewProjection;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorldPos;
varying vec2 vMask;
varying vec2 vMask2;
varying float vDepth;
void main(void) {
  vec4 wp = world * vec4(position, 1.0);
  gl_Position = viewProjection * wp;
  vNormal = normalize(mat3(world) * normal);
  vColor = color.rgb;
  vWorldPos = wp.xyz;
  vMask = uv;
  vMask2 = uv2;
  vDepth = (view * wp).z;
}`;

/**
 * Boden-Shader: Muster je Landnutzung aus Vertex-Gewichten (Pipeline-Daten im Worker gemischt).
 * - Acker: Furchen sin(Querposition) in Feldrichtung, per fwidth in der Ferne ausgeblendet
 * - Wiese/überall: zwei Oktaven Wert-Rauschen
 * - Wald: dunkle Flecken;  Siedlung: gleichmäßiger Rasen
 * `detail` = 0 (Ring 1/2): nur Vertex-Farbe ohne Muster.
 */
const FRAGMENT = /* glsl */ `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorldPos;
varying vec2 vMask;
varying vec2 vMask2;
varying float vDepth;
uniform float detail;
uniform sampler2D texGrass;
uniform sampler2D texCobble;
${LIGHTING_GLSL}
${NOISE_TEX_GLSL}
void main(void) {
  vec2 vWorld = vWorldPos.xz;
  vec3 col = vColor;
  vec3 nrm = normalize(vNormal);
  if (detail > 0.5) {
    float n = kcFbm2(vWorld * 0.18);
    col *= 0.9 + 0.2 * n;
    // Gewicht verläuft stetig über die Feldkante (0,5 = Kante) -> hier auf die Kante schärfen
    float farm = smoothstep(0.42, 0.7, vMask.x);
    if (farm > 0.01) {
      float a = vMask2.y;
      float s = dot(vWorld, vec2(-sin(a), cos(a))) / 1.6;
      float aa = 1.0 - smoothstep(0.25, 0.6, fwidth(s));
      float furrow = 0.5 + 0.5 * sin(s * 6.2832);
      col *= mix(1.0, 0.8 + 0.2 * furrow, farm * aa);
    }
    float forest = vMask.y;
    if (forest > 0.01) {
      float f = kcNoise(vWorld * 0.09 + 31.0);
      col *= mix(1.0, 0.72 + 0.34 * f, forest);
    }
    // Siedlung: Gärten etwas gleichmäßiger (gepflegter Rasen) statt Wiesenflecken
    float town = vMask2.x;
    col = mix(col, vColor * (0.96 + 0.08 * n), min(town, 1.0) * 0.6);
    // Halme: Textur in zwei Größen gegen sichtbare Wiederholung, trockene Stellen
    vec3 g = texture2D(texGrass, vWorld / 2.0).xyz;
    float g2 = texture2D(texGrass, vWorld / 13.0).x;
    float dry = smoothstep(0.5, 0.78, kcFbm2(vWorld * 0.07 + 9.0));
    vec3 grassy = col * mix(vec3(0.84, 0.88, 0.72), vec3(1.08, 0.95, 0.74), dry) * (0.55 + g.x * 1.0) * (0.75 + g2 * 0.6);
    // Ortskern: Pflaster statt Rasen (Gewicht aus dem Worker im Anteil über 1)
    float core = clamp(town - 1.0, 0.0, 1.0);
    core = smoothstep(0.35, 0.6, core + (n - 0.5) * 0.25);
    vec3 cob = texture2D(texCobble, vWorld / 2.0).xyz;
    float shadeBaked = clamp(dot(vColor, vec3(0.333)) / 0.53, 0.45, 1.0);
    vec3 paved = vec3(0.5, 0.47, 0.42) * (cob.x * 2.1) * (0.85 + 0.25 * n) * shadeBaked;
    paved = mix(paved, vec3(0.28, 0.33, 0.16) * (0.5 + g.x), smoothstep(0.62, 0.75, n) * (1.0 - smoothstep(0.24, 0.34, cob.x)));
    col = mix(grassy, paved, core);
    nrm = kcBump(nrm, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), mix(g, cob, core), 0.8);
  }
  gl_FragColor = vec4(kcFinish(col * kcLit(nrm, kcShadow(vWorldPos, normalize(vNormal))), vDepth), 1.0);
}`;

/** Gelände-Material (detail 1 = Ring 0 mit Mustern, 0 = Fernkacheln ohne Muster). */
export function createTerrainMaterial(scene: Scene, name: string, detail: number): ShaderMaterial {
  const m = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ['position', 'normal', 'color', 'uv', 'uv2'],
      uniforms: ['world', 'view', 'viewProjection', 'detail', ...LIGHTING_UNIFORMS],
      samplers: ['texGrass', 'texCobble', ...LIGHTING_SAMPLERS],
    },
  );
  m.setFloat('detail', detail);
  return m;
}
