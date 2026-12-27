import { LIGHTING_GLSL } from '../shaders/lighting.glsl.ts';
import { NOISE_TEX_GLSL } from '../shaders/noise.glsl.ts';

/**
 * Fassaden im Fragment-Shader: Fensterraster aus uv (Fensterachsen zu je 3 Einheiten, Höhe in m) und uv2.x
 * (Fassadentyp + 100 · Ladenfarbe + 1000 · Ladenfront). Putz, Holz und Ziegel aus eigenen Texturen, Fenster mit
 * Laibungstiefe (Parallaxe), Sprossen, Vorhang und Himmelsspiegelung. Ein Material für alle Gebäude.
 */
export const BUILDING_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
attribute vec2 uv2;
uniform mat4 world;
uniform mat4 viewProjection;
uniform mat4 view;
varying vec3 vNormal;
varying vec4 vColor;
varying vec2 vUV;
varying vec2 vUV2;
varying vec3 vWorldPos;
varying float vDepth;
void main(void) {
  vec4 wp = world * vec4(position, 1.0);
  gl_Position = viewProjection * wp;
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(world) * normal);
  vColor = color;
  vUV = uv;
  vUV2 = uv2;
  vDepth = (view * wp).z;
}`;

export const BUILDING_FRAGMENT = /* glsl */ `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec3 vNormal;
varying vec4 vColor;
varying vec2 vUV;
varying vec2 vUV2;
varying vec3 vWorldPos;
varying float vDepth;
uniform float detail;
uniform vec3 cameraPosition;
uniform sampler2D texPlaster;
uniform sampler2D texRoof;
uniform sampler2D texWood;
${LIGHTING_GLSL}
${NOISE_TEX_GLSL}

float box(vec2 p, vec2 lo, vec2 hi) {
  vec2 s = step(lo, p) * step(p, hi);
  return s.x * s.y;
}
const vec3 SANDSTONE = vec3(0.47, 0.35, 0.29);

/** Scheibe: dunkler Raum, Vorhang (hell, unten offen), Himmel nach Fresnel gespiegelt. */
vec3 pane(vec2 q, float rnd, vec3 v, vec3 n, float curtain) {
  vec3 room = mix(vec3(0.05, 0.05, 0.055), vec3(0.15, 0.12, 0.09), rnd * q.y);
  float fold = 0.8 + 0.2 * sin(q.x * 46.0);
  float side = step(q.x, 0.22 + 0.1 * rnd) + step(0.78 - 0.1 * rnd, q.x);
  room = mix(room, vec3(0.5, 0.48, 0.44) * fold, curtain * clamp(side + step(0.86, rnd), 0.0, 1.0));
  vec3 r = reflect(-v, n);
  float f = 0.12 + 0.75 * pow(1.0 - max(dot(v, n), 0.0), 3.0);
  return mix(room, kcSky(r) * 0.95, f);
}

void main(void) {
  vec3 base = vColor.rgb;
  float code = floor(vUV2.x + 0.5);
  float shop = floor(code / 1000.0 + 0.0001);
  code -= shop * 1000.0;
  float shutter = floor(code / 100.0 + 0.001);   // 0 keine, 1 grün, 2 rot, 3 grau
  float facade = code - shutter * 100.0;
  vec3 shutterCol = shutter < 1.5 ? vec3(0.17, 0.24, 0.18) : shutter < 2.5 ? vec3(0.32, 0.15, 0.12) : vec3(0.42, 0.43, 0.43);
  float levelH = max(vUV2.y, 2.2);
  vec2 uv = vUV;
  vec3 col = base;
  vec3 n = normalize(vNormal);
  vec3 t = normalize(vec3(-n.z, 0.0, n.x) + vec3(1e-5, 0.0, 0.0));
  vec3 bump = vec3(0.5);
  float glassMask = 0.0;
  vec3 glassCol = vec3(0.0);
  float ao = 1.0;
  bool wall = facade < 9.5;

  if (detail < 0.5) {
    // Ferne Kacheln: angedeutete Fensterreihen statt nackter Blöcke
    if (wall && abs(n.y) < 0.5) {
      float w = box(vec2(fract(dot(vWorldPos, t) / 3.0), fract(vWorldPos.y / 2.9)), vec2(0.33, 0.3), vec2(0.67, 0.75));
      col = mix(col, vec3(0.2, 0.22, 0.25), w * 0.55 * (1.0 - smoothstep(250.0, 500.0, vDepth)));
    }
  } else if (wall && abs(n.y) < 0.5) {
    vec3 v = normalize(cameraPosition - vWorldPos);
    vec2 m = vec2(dot(vWorldPos, t), vWorldPos.y);  // Meter auf der Wand
    vec3 plaster = texture2D(texPlaster, m / 2.0).xyz;
    vec3 wood = texture2D(texWood, m).xyz;
    float grime = kcFbm2(vec2(m.x * 0.5, m.y * 0.16));
    bump = plaster;
    col = base * (plaster.x * 2.0) * (0.86 + 0.24 * grime);
    // Regenfahnen von oben, Spritzwasser am Sockel
    col *= 1.0 - 0.16 * smoothstep(0.5, 0.8, kcNoise(vec2(m.x * 2.6, m.y * 0.12)));
    if (facade < 8.5 && facade != 6.0) col *= 1.0 - 0.3 * (1.0 - smoothstep(0.2, 1.3, uv.y + grime * 0.6));

    float level = floor((uv.y - 0.2) / levelH);
    float inLevels = step(0.0, level) * step(0.0, uv.x);
    vec2 cell = vec2(fract(uv.x / 3.0), (uv.y - 0.2) / levelH - level);
    float axis = floor(uv.x / 3.0);
    float rnd = kcHash(vec2(axis + 0.5, level + 3.5) + floor(vUV2.x) * 0.13);
    // Fensteröffnung je Fassadentyp (Anteile der Achse bzw. Geschosshöhe)
    vec2 lo = vec2(0.33, 0.3), hi = vec2(0.67, 0.8);
    float hasWin = 0.0;
    bool timber = facade > 0.5 && facade < 1.5;
    bool front = shop > 0.5 && level < 0.5 && uv.y < 3.1;
    if (facade < 1.5) hasWin = inLevels;
    if (facade > 3.5 && facade < 4.5) { hasWin = inLevels; lo = vec2(0.3, 0.2); hi = vec2(0.7, 0.84); }
    if (facade > 2.5 && facade < 3.5) { hasWin = inLevels; lo = vec2(0.03, 0.25); hi = vec2(0.97, 0.85); }
    if (front) { lo = vec2(0.09, 0.42 / levelH); hi = vec2(0.91, 2.35 / levelH); }

    if (facade > 5.5 && facade < 6.5) {   // Haustür: Kassetten, Oberlicht, Steingewände
      float frame = 1.0 - box(uv, vec2(0.12, 0.0), vec2(0.88, 0.93));
      vec2 pq = fract(uv * vec2(2.0, 3.2));
      float edge = box(pq, vec2(0.14, 0.12), vec2(0.86, 0.88)) - box(pq, vec2(0.2, 0.17), vec2(0.8, 0.83));
      vec3 dcol = mix(vec3(0.25, 0.14, 0.08), vec3(0.13, 0.2, 0.16), step(0.5, kcHash(floor(m.xx * 0.2)))) * (wood.x * 2.0);
      col = dcol * (1.0 - 0.45 * edge);
      float light = box(uv, vec2(0.2, 0.74), vec2(0.8, 0.9));
      glassMask = light;
      glassCol = pane(uv, 0.3, v, n, 0.0);
      col = mix(col, SANDSTONE * (plaster.x * 1.9), frame);
      col = mix(col, vec3(0.7, 0.6, 0.35), box(uv, vec2(0.78, 0.44), vec2(0.82, 0.5)));
    } else if (facade > 6.5 && facade < 7.5) {   // Kirchenschiff: hohe Rundbogenfenster, Sandsteinsockel
      float cx = fract(uv.x / 4.0) - 0.5;
      float topY = levelH - 1.4;
      float w = step(abs(cx * 4.0), 0.45) * step(2.2, uv.y) * step(uv.y, topY)
        * step(length(vec2(cx * 4.0, max(uv.y - (topY - 0.45), 0.0))), 0.45);
      glassMask = w;
      glassCol = pane(vec2(0.5), 0.2, v, n, 0.0) * 0.8;
      col = mix(col, SANDSTONE * (plaster.x * 2.0), step(uv.y, 0.6));
    } else if (facade > 7.5 && facade < 8.5) {   // Kirchturm: Schallöffnungen oben, schmale Fenster, Ecksteine
      float x = uv.x;
      float topY = levelH - 2.2;
      float sound = step(abs(x - 0.5), 0.12) * step(levelH - 5.0, uv.y) * step(uv.y, topY)
        * step(length(vec2(x - 0.5, max(uv.y - (topY - 0.12), 0.0) / 3.0)), 0.12);
      float slit = step(abs(x - 0.5), 0.04) * step(0.6, fract(uv.y / 6.0)) * step(uv.y, levelH - 7.0) * step(3.0, uv.y);
      col = mix(col, SANDSTONE * (plaster.x * 2.0), (step(x, 0.06) + step(0.94, x)) * 0.8);
      col = mix(col, vec3(0.08, 0.07, 0.07), max(sound, slit));
      col = mix(col, SANDSTONE, step(uv.y, 0.6));
    } else if (facade > 8.5) {            // Giebel: Dachfenster, bei Fachwerk Balken
      float r = abs(uv.x);
      if (shutter > 0.5) {
        float b = step(fract(uv.x / 1.3 + 0.5), 0.13) + step(fract(uv.y / 1.7), 0.1);
        col = mix(col, vec3(0.2, 0.13, 0.085) * (wood.x * 2.0), min(b, 1.0));
      }
      if (vUV2.y > 2.4) {
        float open = step(r, 0.42) * step(0.7, uv.y) * step(uv.y, 1.75);
        float fr = step(r, 0.54) * step(0.58, uv.y) * step(uv.y, 1.87) - open;
        col = mix(col, vec3(0.62, 0.58, 0.52), fr);
        glassMask = open * (1.0 - step(r, 0.03));
        glassCol = pane(vec2(r, uv.y), 0.4, v, n, 0.0);
        col = mix(col, vec3(0.75), open);
      }
    } else if (facade > 1.5 && facade < 2.5) {   // Scheune: senkrechte Bretter, großes Tor
      vec3 w2 = texture2D(texWood, m.yx * vec2(0.7, 1.0)).xyz;
      float pl = fract(m.x / 0.24);
      col = base * 0.62 * (w2.x * 2.0) * (0.8 + 0.35 * kcHash(vec2(floor(m.x / 0.24), 1.0)));
      col *= smoothstep(0.0, 0.07, pl) * smoothstep(1.0, 0.95, pl);
      float gate = box(vec2(fract(uv.x / 9.0), uv.y), vec2(0.35, 0.0), vec2(0.65, 3.4));
      col = mix(col, col * 0.55, gate);
    } else if (facade > 4.5) {
      col *= 0.93 + 0.07 * step(0.03, fract(uv.y / 1.2));
    }

    if (timber && !front) {
      // Fachwerk: Schwellen, Ständer beidseits der Fenster, Streben nur in Randfeldern
      float w = 0.055;
      float post = step(abs(cell.x - 0.27), w * 0.8) + step(abs(cell.x - 0.73), w * 0.8) + step(cell.x, 0.045) + step(0.955, cell.x);
      float rail = step(cell.y, 0.06) + step(0.95, cell.y) + step(abs(cell.y - 0.25), 0.028) + step(abs(cell.y - 0.85), 0.024);
      float sx = cell.x < 0.5 ? cell.x / 0.27 : (1.0 - cell.x) / 0.27;
      float strut = step(sx, 1.0) * step(abs(sx - cell.y), 0.11) * step(0.45, kcHash(vec2(axis, level * 3.0 + 1.0)));
      float b = clamp(post + rail + strut, 0.0, 1.0) * step(0.2, uv.y) * step(0.0, uv.x);
      vec3 beam = vec3(0.2, 0.13, 0.085) * (wood.x * 2.0);
      col = mix(col, beam, b);
      bump = mix(bump, wood, b);
    }

    if (hasWin > 0.5) {
      vec2 sz = vec2(3.0, levelH);
      vec2 mid = (lo + hi) * 0.5, hs = (hi - lo) * 0.5;
      vec2 d = (abs(cell - mid) - hs) * sz;      // Abstand zur Öffnung in m (< 0 innen)
      float outside = max(d.x, d.y);
      bool plain = facade < 1.5 && !front;
      // Gewände und Fensterbank
      if (outside > 0.0 && plain) {
        float surround = step(outside, 0.11);
        vec3 stone = timber ? vec3(0.24, 0.16, 0.11) : mix(SANDSTONE, base * 0.8, step(0.55, kcHash(floor(base.rg * 90.0))));
        col = mix(col, stone * (plaster.x * 2.0), surround);
        float under = (lo.y - cell.y) * sz.y;
        float sill = step(d.x, 0.16) * step(0.0, under) * step(under, 0.09);
        col = mix(col, vec3(0.6, 0.56, 0.5), sill);
        ao *= 1.0 - 0.35 * step(d.x, 0.14) * step(0.09, under) * (1.0 - smoothstep(0.09, 0.4, under));
        if (shutter > 0.5) {
          // Klappläden: Rahmen, schräge Lamellen, Schattenkante
          float sx = d.x - 0.13;
          float sw = hs.x * sz.x * 0.92;
          float in1 = step(0.0, sx) * step(sx, sw) * step(d.y, 0.02);
          float slat = fract(m.y * 15.0);
          float rim = max(step(sx, 0.05) + step(sw - 0.05, sx), step(-0.07, d.y) + step(abs(cell.y - mid.y) * sz.y, 0.035));
          vec3 sc = shutterCol * (wood.x * 0.8 + 0.6) * mix(0.55 + 0.6 * slat, 1.0, min(rim, 1.0));
          col = mix(col, sc, in1);
          ao *= 1.0 - 0.4 * (1.0 - in1) * step(sw, sx) * (1.0 - smoothstep(sw, sw + 0.09, sx)) * step(d.y, 0.0);
        }
      }
      if (outside <= 0.0) {
        // Parallaxe: Fensterebene liegt 14 cm hinter der Wand
        float depth = front ? 0.22 : 0.14;
        float vn = max(dot(v, n), 0.12);
        vec2 sh = vec2(dot(v, t), v.y) / vn * depth;
        vec2 q = (cell * sz) - sh;
        vec2 qd = abs(q - mid * sz) - hs * sz;
        vec2 uvp = (q - lo * sz) / ((hi - lo) * sz);
        if (max(qd.x, qd.y) > 0.0) {
          float down = step(qd.x, qd.y) * step(q.y, lo.y * sz.y);  // Sicht auf die Fensterbank innen
          col = (front ? vec3(0.32, 0.27, 0.22) : base * 0.8) * mix(0.55, 0.95, down);
        } else {
          float bars = step(-0.055, max(qd.x, qd.y));
          if (!front) {
            bars = max(bars, step(abs(uvp.x - 0.5) * (hi.x - lo.x) * sz.x, 0.045));
            bars = max(bars, step(abs(uvp.y - 0.66) * (hi.y - lo.y) * sz.y, 0.022) * step(0.35, kcHash(floor(base.gb * 70.0))));
          }
          vec3 frameCol = front ? vec3(0.16, 0.14, 0.12) : vec3(0.78, 0.76, 0.71);
          col = frameCol;
          glassMask = 1.0 - bars;
          glassCol = pane(uvp, rnd, v, n, front ? 0.0 : 1.0);
          if (front) {
            // Schaufenster: warm beleuchtete Auslage in Regalen
            vec2 g = vec2(uvp.x * 6.0, uvp.y * 3.0) + sh * 2.0;
            float item = kcHash(floor(g) + axis * 3.0);
            vec2 gf = fract(g);
            float obj = step(abs(gf.x - 0.5), 0.18 + 0.2 * item) * step(gf.y, 0.35 + 0.45 * item) * step(0.1, gf.y);
            vec3 goods = mix(vec3(0.62), 0.5 + 0.5 * cos(6.2832 * (item + vec3(0.0, 0.18, 0.4))), 0.4);
            vec3 inside = mix(vec3(0.2, 0.15, 0.1), goods * vec3(0.62, 0.5, 0.38), obj) + vec3(0.12, 0.08, 0.04) * uvp.y;
            glassCol = mix(inside, glassCol, 0.62);
          }
          // Verschattung durch den Sturz
          float top = clamp(-qd.y * step(mid.y * sz.y, q.y) / 0.25 + step(q.y, mid.y * sz.y), 0.0, 1.0);
          ao *= mix(0.55, 1.0, top);
        }
      }
    }
    if (front) {
      // Ladenfront: Blende über den Fenstern in Ladenfarbe
      vec3 paint = shop < 1.5 ? vec3(0.16, 0.27, 0.22) : shop < 2.5 ? vec3(0.42, 0.12, 0.1) : shop < 3.5 ? vec3(0.13, 0.19, 0.3) : vec3(0.5, 0.36, 0.17);
      float blend = step(2.45, uv.y) * step(uv.y, 2.98);
      col = mix(col, paint * (0.75 + wood.x * 0.5), blend);
      ao *= 1.0 - 0.45 * step(uv.y, 2.45) * smoothstep(2.25, 2.45, uv.y);
    }
    if (facade < 1.5 && uv.y < 0.42) {
      col = SANDSTONE * (plaster.x * 1.8) * (0.8 + 0.3 * grime);
      glassMask = 0.0;
    }
    n = kcBump(n, t, vec3(0.0, 1.0, 0.0), bump, 0.55 * (1.0 - glassMask));
  } else if (facade > 9.5 && facade < 10.5) {
    // Biberschwanz-Dach: uv in m entlang Traufe und Schräge
    vec3 r = texture2D(texRoof, uv / 2.0).xyz;
    float age = kcFbm2(vWorldPos.xz * 0.6);
    col = base * (r.x * 2.2) * (0.78 + 0.4 * age);
    col = mix(col, vec3(0.24, 0.25, 0.14) * (r.x * 2.0), smoothstep(0.6, 0.8, kcFbm2(vWorldPos.xz * 0.35 + 5.0)) * 0.4);
    vec3 up = normalize(cross(t, n));
    n = kcBump(n, t, up.y > 0.0 ? up : -up, r, 0.8);
  } else if (facade > 10.5) {
    col = base * (texture2D(texPlaster, vWorldPos.xz / 3.0).x * 2.0) * (0.8 + 0.3 * kcFbm2(vWorldPos.xz * 0.4));
  }

  vec3 gn = normalize(vNormal);
  float sh = kcShadow(vWorldPos, gn);
  vec3 lit = col * kcLit(n, sh) * ao;
  if (glassMask > 0.5) lit = glassCol * (0.62 + 0.38 * sh) * ao;
  gl_FragColor = vec4(kcFinish(lit, vDepth), 1.0);
}`;
