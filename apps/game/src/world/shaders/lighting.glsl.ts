import { ZENITH, GROUND_LIGHT, HORIZON, SKY_LIGHT, SUN_COLOR, SUN_DIR, WRAP, glslVec3 } from '../sky/skyColors.ts';

/** Uniforms des Licht-Bausteins (in jede ShaderMaterial-Uniformliste aufnehmen). */
export const LIGHTING_UNIFORMS = ['fogRange', 'shadowMatrix', 'shadowInfo'];
/** Texturen des Licht-Bausteins (Schattenkarte der Sonne, siehe `SunShadow`). */
export const LIGHTING_SAMPLERS = ['shadowMap', 'texNoise'];

/**
 * Gemeinsamer Licht- und Nebel-Baustein aller Welt-Shader (Gelände, Straßen, Gebäude, Bäume, Wasser).
 * Spiegelt `world/sky/skyColors.ts`; Konstanten werden von dort eingesetzt, damit TS und GLSL übereinstimmen.
 * - kcLight(n): Hemisphäre + Wrap-Sonne
 * - kcShadow(wp, n): Schlagschatten der Sonne 0 … 1 (4 gefilterte Abtastungen)
 * - kcLit(n, sh): wie kcLight, Sonne mit Schatten gewichtet;  kcSky(d): Himmelsfarbe für Spiegelungen
 * - kcToneMap(c): Khronos-PBR-Neutral-Kurve (im Shader, kein Post-Process-Pass)
 * - kcFinish(c, depth): Tone-Mapping, dann linearer Nebel in Horizontfarbe
 */
export const LIGHTING_GLSL = /* glsl */ `
uniform vec2 fogRange;
uniform highp sampler2D shadowMap;
uniform sampler2D texNoise;
uniform mat4 shadowMatrix;
uniform vec4 shadowInfo; // (minZ, minZ + maxZ, Texelgröße, 1 = an)
const vec3 KC_SUN_DIR = ${glslVec3(SUN_DIR)};
const vec3 KC_SUN_COLOR = ${glslVec3(SUN_COLOR)};
const vec3 KC_SKY_LIGHT = ${glslVec3(SKY_LIGHT)};
const vec3 KC_GROUND_LIGHT = ${glslVec3(GROUND_LIGHT)};
const vec3 KC_HORIZON = ${glslVec3(HORIZON)};
const vec3 KC_ZENITH = ${glslVec3(ZENITH)};
const float KC_WRAP = ${WRAP.toFixed(4)};

vec3 kcLight(vec3 n) {
  float d = max(0.0, (dot(n, -KC_SUN_DIR) + KC_WRAP) / (1.0 + KC_WRAP));
  return mix(KC_GROUND_LIGHT, KC_SKY_LIGHT, n.y * 0.5 + 0.5) + KC_SUN_COLOR * d;
}

vec3 kcLit(vec3 n, float sh) {
  float d = max(0.0, (dot(n, -KC_SUN_DIR) + KC_WRAP) / (1.0 + KC_WRAP));
  return mix(KC_GROUND_LIGHT, KC_SKY_LIGHT, n.y * 0.5 + 0.5) + KC_SUN_COLOR * (d * sh);
}

float kcShadowTap(vec2 uv, float z) {
  // Bilinear gewichteter Tiefenvergleich: weiche Kante aus einer Karte ohne Hardware-Vergleich
  vec2 p = uv / shadowInfo.z - 0.5;
  vec2 f = fract(p);
  vec2 b = (floor(p) + 0.5) * shadowInfo.z;
  vec2 o = vec2(shadowInfo.z, 0.0);
  vec4 s = step(vec4(z), vec4(texture2D(shadowMap, b).x, texture2D(shadowMap, b + o.xy).x,
    texture2D(shadowMap, b + o.yx).x, texture2D(shadowMap, b + o.xx).x));
  return mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y);
}

float kcShadow(vec3 wp, vec3 n) {
  if (shadowInfo.w < 0.5) return 1.0;
  vec4 q = shadowMatrix * vec4(wp + n * 0.06, 1.0);
  vec2 uv = q.xy * 0.5 + 0.5;
  vec2 e = abs(q.xy);
  float edge = max(e.x, e.y);
  if (edge > 0.99) return 1.0;
  float z = clamp((q.z + shadowInfo.x) / shadowInfo.y, 0.0, 1.0) - 0.0009;
  return mix(kcShadowTap(uv, z), 1.0, smoothstep(0.8, 0.98, edge));
}

/** Himmelsfarbe in Richtung d, unter dem Horizont Bodenton (für Scheiben und Lack). */
vec3 kcSky(vec3 d) {
  vec3 up = mix(KC_HORIZON, KC_ZENITH, sqrt(clamp(d.y, 0.0, 1.0)));
  return mix(vec3(0.3, 0.28, 0.25), up, smoothstep(-0.08, 0.06, d.y));
}

/** Normale aus einer Oberflächentextur (G/B) entlang der Achsen t und b. */
vec3 kcBump(vec3 n, vec3 t, vec3 b, vec3 tex, float s) {
  vec2 k = (tex.yz * 2.0 - 1.0) * s;
  return normalize(n + t * k.x + b * k.y);
}

vec3 kcToneMap(vec3 c) {
  const float start = 0.76;
  const float desat = 0.15;
  float x = min(c.r, min(c.g, c.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= offset;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < start) return c;
  const float d = 1.0 - start;
  float newPeak = 1.0 - d * d / (peak + d - start);
  c *= newPeak / peak;
  float g = 1.0 - 1.0 / (desat * (peak - newPeak) + 1.0);
  return mix(c, vec3(newPeak), g);
}

vec3 kcFinish(vec3 lit, float depth) {
  float f = clamp((depth - fogRange.x) / max(0.001, fogRange.y - fogRange.x), 0.0, 1.0);
  return mix(kcToneMap(lit), KC_HORIZON, f);
}
`;
