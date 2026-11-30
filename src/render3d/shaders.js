// GLSL for Renderer 2.0. Written in GLSL1 style; three.js upgrades it to GLSL 3.00 on
// WebGL2. Engine space: x right, y up, z forward. Three space flips z (zThree = -zEngine).
// Scene shaders end with three's tonemapping/colorspace chunks so they're correct both
// when drawing into the HDR scene target (no-ops there) and straight to the screen.

export const COMMON = /* glsl */ `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise2(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

// Fragment-only helpers (fwidth is not available in vertex shaders).
export const FRAG_COMMON = /* glsl */ `
${COMMON}
vec3 applyFog(vec3 col, vec3 fogCol, float dist, float farZ) { return mix(col, fogCol, smoothstep(farZ * 0.5, farZ, dist)); }
`;

// Vertigo (GAME-DESIGN §7): the world ahead bends (curves, hills, crests) and twists (barrel
// rolls). Zero at the runner, so gameplay and controls never change. Missing uniform = 0.
export const BEND_GLSL = /* glsl */ `
uniform vec4 uBend; // x: sideways curve, y: hills, z: twist (rad per metre), w: crest
vec3 bendWorld(vec3 w) {
  float d = max(0.0, -w.z);
  w.x += uBend.x * d * d;
  w.y += uBend.y * d * d + uBend.w * d * (1.0 - d / 150.0) * 0.12;
  if (abs(uBend.z) > 0.00001) {
    float a = uBend.z * d;
    float c = cos(a); float s = sin(a);
    float rx = w.x; float ry = w.y - 1.2;
    w.x = rx * c - ry * s;
    w.y = rx * s + ry * c + 1.2;
  }
  return w;
}`;

// ---------------------------------------------------------------- sky dome
export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w; // always at the far plane
}`;

export const SKY_FRAG = /* glsl */ `
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uFog;
uniform vec3 uSunTop; uniform vec3 uSunBottom; uniform vec3 uCity; uniform vec3 uSil;
uniform float uTime; uniform float uSilA; uniform float uSilB; uniform float uBlend; uniform float uStars;
uniform float uInvert; uniform float uMirrorSky; uniform float uFlash; uniform float uBoltAz; uniform float uSkyStream; uniform float uBlackout; uniform float uReal;
uniform float uWorldKind; // real worlds: 0 snow, 1 volcano, 2 autumn, 3 city, 4 desert, 5 moon, 6 ocean
varying vec3 vDir;
${FRAG_COMMON}
float silhouette(float kind, float az) {
  // 0 city, 1 mountains, 2 dunes, 3 waves, 4 volcano, 5 canopy, 6 crystals, 7 void
  if (kind < 0.5) { float b = floor(az * 46.0); float h = 0.012 + hash11(b) * 0.05; return h * (0.35 + 0.65 * smoothstep(0.05, 0.4, abs(az))); }
  if (kind < 1.5) return 0.02 + 0.07 * abs(sin(az * 7.0 + 1.3)) * (0.6 + 0.4 * noise2(vec2(az * 9.0, 2.0)));
  if (kind < 2.5) return 0.012 + 0.03 * (0.5 + 0.5 * sin(az * 5.0)) + 0.008 * sin(az * 17.0);
  if (kind < 3.5) return 0.006 + 0.008 * sin(az * 30.0 + uTime * 1.5);
  if (kind < 4.5) return 0.015 + 0.09 * smoothstep(0.35, 0.0, abs(az - 0.55)) + 0.03 * noise2(vec2(az * 12.0, 1.0));
  if (kind < 5.5) return 0.03 + 0.03 * noise2(vec2(az * 22.0, 3.0));
  if (kind < 6.5) return 0.01 + 0.08 * pow(abs(fract(az * 9.0) - 0.5) * 2.0, 3.0);
  if (kind < 7.5) return 0.004;                                                                  // void
  if (kind < 8.5) { float b = floor(az * 70.0); return (0.02 + hash11(b + 3.0) * 0.06) * (0.4 + 0.6 * smoothstep(0.0, 0.3, abs(az))); } // market
  if (kind < 9.5) return 0.02 + 0.13 * smoothstep(0.45, 0.0, abs(az + 0.35)) + 0.02 * noise2(vec2(az * 10.0, 4.0)); // sakura: lone cone
  if (kind < 10.5) return 0.012 + 0.075 * smoothstep(0.46, 0.54, noise2(vec2(az * 6.0, 7.0)));  // canyon mesas
  if (kind < 11.5) return 0.05 + 0.09 * noise2(vec2(az * 3.0, uTime * 0.04));                   // storm thunderheads
  if (kind < 12.5) return -1.0;                                                                  // mirror: no horizon
  if (kind < 13.5) return 0.003;                                                                 // inverted: city overhead
  if (kind < 14.5) return 0.02 + 0.07 * abs(fract(az * 6.0 + uTime * 0.05) - 0.5);              // kaleido teeth
  return 0.01 + 0.08 * step(0.7, hash11(floor(az * 30.0) + floor(uTime * 3.0)));                // glitch bars
}
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  float az = atan(d.x, -d.z);
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, e));
  col = mix(col, uTop, smoothstep(0.22, 0.65, e));
  // stars
  if (e > 0.04) {
    vec2 g = vec2(az * 120.0, e * 140.0);
    vec2 cell = floor(g);
    float h = hash21(cell);
    if (h > 0.985) {
      vec2 f = fract(g) - 0.5;
      float tw = 0.6 + 0.4 * sin(uTime * (2.0 + h * 5.0) + h * 40.0);
      col += vec3(1.0) * smoothstep(0.18, 0.0, length(f)) * tw * uStars * smoothstep(0.04, 0.2, e);
    }
  }
  // synthwave sun with scanlines
  vec2 sp = vec2(az, e - 0.075);
  float r = length(sp * vec2(1.0, 1.0));
  float disc = smoothstep(0.155, 0.15, r);
  float band = sp.y < 0.0 ? step(0.55 + sp.y * 4.5, fract(sp.y * 34.0)) : 1.0;
  vec3 sunCol = mix(uSunBottom, uSunTop, clamp(sp.y / 0.15 * 0.5 + 0.5, 0.0, 1.0));
  col = mix(col, sunCol * 1.25, disc * band);
  col += uSunBottom * exp(-r * 9.0) * 0.32 + uSunTop * exp(-r * 22.0) * 0.18;
  // horizon silhouettes (sector-dependent), blended across sectors
  float hs = mix(silhouette(uSilA, az), silhouette(uSilB, az), uBlend);
  if (e < hs && e > -0.02) {
    col = uSil;
    if ((uSilA < 0.5 || (uSilA > 7.5 && uSilA < 8.5)) && uBlend < 0.5) {
      vec2 w = vec2((az + uTime * 0.03 * uSkyStream) * 420.0, e * 420.0);
      float lit = step(0.72, hash21(floor(w))) * step(0.25, fract(w.x)) * step(0.3, fract(w.y));
      col += uCity * lit * 0.9;
    }
  }
  col += uCity * exp(-abs(e) * 60.0) * 0.35; // horizon haze glow
  // Inverted Lumen: your city hangs from the top of the sky, windows lit
  if (uInvert > 0.01) {
    float b = floor(az * 46.0);
    float hang = 0.1 + hash11(b) * 0.22;
    if (e > 0.6 - hang) {
      vec2 w = vec2(az * 420.0, e * 420.0);
      float lit = step(0.7, hash21(floor(w))) * step(0.25, fract(w.x)) * step(0.3, fract(w.y));
      col = mix(col, uSil * 1.3 + uCity * lit * 0.9, uInvert);
    }
    col += uCity * exp(-abs(e - (0.6 - 0.1)) * 30.0) * 0.25 * uInvert;
  }
  // Storm Spire lightning (flash-safe: the renderer keeps it well under 3 flashes per second)
  if (uFlash > 0.001) {
    float bx = az - uBoltAz + 0.012 * sin(e * 90.0) + 0.006 * sin(e * 230.0);
    float bolt = exp(-abs(bx) * 500.0) * step(0.0, e) * step(e, 0.55);
    col += vec3(0.75, 0.82, 1.0) * uFlash * (0.22 + bolt * 3.0);
  }
  if (e < -0.02) {
    // Mirror Flats: the ground mirrors the sky, so the horizon disappears
    vec3 refl = mix(uHorizon, uMid, smoothstep(0.0, 0.22, -e));
    refl = mix(refl, uTop, smoothstep(0.22, 0.65, -e));
    col = mix(uFog, refl, uMirrorSky);
  }
  if (uReal > 0.001) {
    float wk = uWorldKind;
    vec3 real = mix(uHorizon, uMid, smoothstep(0.0, 0.25, e));
    real = mix(real, uTop, smoothstep(0.25, 0.8, e));
    // clouds (none on the Moon; heavy dark smoke over the volcano)
    vec2 cp = vec2(az * 2.6 + uTime * 0.004, e * 7.0);
    float cover = wk > 0.5 && wk < 1.5 ? 0.4 : wk > 3.5 && wk < 4.5 ? 0.66 : 0.52;
    float cl = smoothstep(cover, cover + 0.26, fbm(cp * vec2(1.0, 2.4))) * smoothstep(0.03, 0.14, e) * (1.0 - smoothstep(0.4, 0.7, e));
    vec3 cloudCol = wk > 0.5 && wk < 1.5 ? vec3(0.16, 0.1, 0.09) : wk > 2.5 && wk < 3.5 ? vec3(1.0, 0.66, 0.55) : wk > 1.5 && wk < 2.5 ? vec3(1.0, 0.93, 0.82) : vec3(1.0);
    if (wk < 4.5 || wk > 5.5) real = mix(real, cloudCol, cl * (wk > 0.5 && wk < 1.5 ? 0.9 : 0.75));
    // the sun: high and white at noon (desert), low and orange at dusk (city), a red disc through smoke
    vec2 sunAt = wk > 2.5 && wk < 3.5 ? vec2(0.3, 0.05) : wk > 1.5 && wk < 2.5 ? vec2(0.36, 0.12) : wk > 3.5 && wk < 4.5 ? vec2(0.3, 0.42) : vec2(0.42, 0.24);
    vec3 sunCol = wk > 2.5 && wk < 3.5 ? vec3(1.0, 0.62, 0.34) : wk > 0.5 && wk < 1.5 ? vec3(1.0, 0.36, 0.12) : vec3(1.0, 0.96, 0.86);
    float rs = length(vec2(az - sunAt.x, e - sunAt.y));
    float sunR = wk > 3.5 && wk < 4.5 ? 0.04 : wk > 2.5 && wk < 3.5 ? 0.045 : 0.03;
    real += sunCol * (smoothstep(sunR, sunR - 0.005, rs) * 1.6 + exp(-rs * (wk > 3.5 && wk < 4.5 ? 6.0 : 10.0)) * 0.3);
    vec3 farCol = vec3(0.62, 0.7, 0.82);
    vec3 nearCol = vec3(0.42, 0.5, 0.6);
    vec3 capCol = vec3(0.97, 0.98, 1.0);
    float m1 = 0.025 + 0.085 * abs(sin(az * 4.3 + 1.3)) * (0.55 + 0.45 * noise2(vec2(az * 7.0, 2.0)));
    float m2 = 0.015 + 0.05 * abs(sin(az * 7.1 + 0.4)) * (0.6 + 0.4 * noise2(vec2(az * 11.0, 5.0)));
    if (wk < 0.5) {
      if (e < m1 && e > -0.02) real = mix(farCol, capCol, smoothstep(m1 - 0.03, m1 - 0.004, e));
      if (e < m2 && e > -0.02) real = mix(nearCol, vec3(0.92, 0.95, 1.0), smoothstep(m2 - 0.02, m2 - 0.003, e));
    } else if (wk < 1.5) {
      // volcano cones with glowing craters, a red glow along the horizon
      real += vec3(1.0, 0.3, 0.05) * exp(-max(e, 0.0) * 18.0) * 0.5;
      float c1 = 0.02 + 0.16 * max(0.0, 1.0 - abs(az - 0.62) * 4.2) + 0.01 * noise2(vec2(az * 30.0, 1.0));
      float c2 = 0.015 + 0.09 * max(0.0, 1.0 - abs(az + 0.5) * 5.5) + 0.05 * max(0.0, 1.0 - abs(az + 0.05) * 7.0);
      if (e < c1 && e > -0.02) real = mix(vec3(0.07, 0.04, 0.04), vec3(1.0, 0.35, 0.06), smoothstep(c1 - 0.012, c1, e) * step(0.13, c1));
      if (e < c2 && e > -0.02) real = vec3(0.05, 0.03, 0.03) + vec3(0.8, 0.2, 0.03) * step(abs(az + 0.5), 0.02) * smoothstep(c2 - 0.04, c2, e);
      // smoke plume rising from the big cone
      float plume = smoothstep(0.55, 0.75, fbm(vec2((az - 0.62) * 8.0 - e * 2.0, e * 5.0 - uTime * 0.05))) * smoothstep(0.08, 0.0, abs(az - 0.62 - e * 0.25)) * step(c1, e);
      real = mix(real, vec3(0.1, 0.07, 0.07), plume * 0.85);
    } else if (wk < 2.5) {
      // rolling wooded hills in autumn colours
      float h1 = 0.03 + 0.03 * sin(az * 3.1 + 0.7) + 0.012 * noise2(vec2(az * 40.0, 1.0));
      float h2 = 0.015 + 0.02 * sin(az * 5.3 + 2.1) + 0.01 * noise2(vec2(az * 60.0, 3.0));
      if (e < h1 && e > -0.02) real = mix(vec3(0.55, 0.42, 0.36), vec3(0.72, 0.5, 0.36), noise2(vec2(az * 50.0, e * 90.0)));
      if (e < h2 && e > -0.02) real = mix(vec3(0.45, 0.22, 0.1), vec3(0.62, 0.36, 0.12), noise2(vec2(az * 80.0, e * 120.0)));
    } else if (wk < 3.5) {
      // the skyline at dusk, windows coming on
      float b = floor(az * 60.0);
      float hgt = (0.02 + hash11(b) * 0.09) * (0.5 + 0.5 * smoothstep(0.0, 0.5, abs(az + 0.1)));
      float b2 = floor(az * 34.0 + 0.5);
      float hgt2 = 0.012 + hash11(b2 + 9.0) * 0.045;
      if (e < hgt && e > -0.02) {
        vec2 wp = vec2(az * 900.0, e * 700.0);
        float win = step(0.55, hash21(floor(wp))) * step(0.3, fract(wp.x)) * step(0.35, fract(wp.y));
        real = vec3(0.1, 0.09, 0.17) + vec3(1.0, 0.78, 0.4) * win * 0.8;
      }
      if (e < hgt2 && e > -0.02) real = vec3(0.06, 0.05, 0.1);
    } else if (wk < 4.5) {
      // red mesas and buttes, a heat shimmer on the horizon
      float mesa = 0.012 + 0.07 * smoothstep(0.44, 0.52, noise2(vec2(az * 5.0, 7.0))) + 0.035 * smoothstep(0.5, 0.56, noise2(vec2(az * 11.0, 3.0)));
      if (e < mesa && e > -0.02) {
        float strata = 0.5 + 0.5 * sin(e * 420.0);
        real = mix(vec3(0.62, 0.3, 0.16), vec3(0.8, 0.45, 0.24), strata * 0.5) * (0.85 + 0.15 * sign(sin(az * 40.0)));
      }
      real = mix(real, uHorizon, exp(-abs(e) * 90.0) * 0.4);
    } else if (wk < 5.5) {
      // black sky, hard stars, the Earth hanging over the horizon
      vec2 sp = vec2(az * 260.0, e * 260.0);
      float star = step(0.993, hash21(floor(sp))) * (1.0 - smoothstep(0.05, 0.45, length(fract(sp) - 0.5)));
      real = mix(vec3(0.0), vec3(0.02, 0.03, 0.07), smoothstep(0.0, 0.5, 1.0 - e)) + star * 1.4;
      vec2 ep = vec2(az + 0.38, e - 0.27);
      float er = length(ep);
      if (er < 0.075) {
        vec2 q = ep / 0.075;
        float land = smoothstep(0.5, 0.56, fbm(q * 3.0 + 2.0));
        float cloud = smoothstep(0.55, 0.7, fbm(q * 4.5 + vec2(uTime * 0.003, 5.0)));
        vec3 earth = mix(vec3(0.08, 0.28, 0.7), vec3(0.2, 0.45, 0.2), land);
        earth = mix(earth, vec3(1.0), cloud * 0.85);
        float lit = smoothstep(-0.4, 0.6, dot(normalize(vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))))), normalize(vec3(0.7, 0.3, 0.6))));
        real = earth * (0.08 + lit * 1.1);
      }
      real += vec3(0.4, 0.6, 1.0) * exp(-abs(er - 0.075) * 140.0) * 0.5;
      float hills = 0.01 + 0.025 * abs(sin(az * 6.0 + 1.0)) * noise2(vec2(az * 9.0, 4.0));
      if (e < hills && e > -0.02) real = mix(vec3(0.22, 0.22, 0.24), vec3(0.55, 0.55, 0.58), smoothstep(hills - 0.012, hills, e));
    } else {
      // open sea to the horizon, a distant island, the sun's glint
      float isl = 0.004 + 0.022 * max(0.0, 1.0 - abs(az + 0.62) * 9.0) + 0.012 * max(0.0, 1.0 - abs(az - 0.85) * 14.0);
      if (e < isl && e > 0.0) real = mix(vec3(0.24, 0.38, 0.3), vec3(0.35, 0.5, 0.38), noise2(vec2(az * 90.0, e * 90.0)));
      if (e <= 0.0 && e > -0.02) real = mix(uHorizon, vec3(0.1, 0.45, 0.62), 0.6) + vec3(1.0, 0.95, 0.8) * exp(-abs(az - sunAt.x) * 30.0) * 0.6;
    }
    if (e <= -0.02) real = uFog;
    col = mix(col, real, uReal);
  }
  col *= 1.0 - 0.9 * uBlackout;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- track deck
export const TRACK_VERT = /* glsl */ `
${BEND_GLSL}
varying vec3 vEng;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vEng = vec3(wp.x, wp.y, -wp.z);
  wp.xyz = bendWorld(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const TRACK_FRAG = /* glsl */ `
uniform vec3 uDeckNear; uniform vec3 uDeckFar; uniform vec3 uGrid; uniform vec3 uRail; uniform vec3 uFog; uniform vec3 uSheen;
uniform float uScroll; uniform float uFar; uniform float uTime; uniform float uHalfWidth; uniform float uLaneWidth;
uniform float uRailPulse; uniform float uBlackout;
uniform float uWorldA; uniform float uWorldB; // real world span, metres ahead (M9)
uniform float uWorldKind; // 0 snow, 1 volcano, 2 autumn, 3 city, 4 desert, 5 moon, 6 ocean
varying vec3 vEng;
${FRAG_COMMON}
vec3 snowDeck(float x, float zz) {
  float n = fbm(vec2(x * 0.9, zz * 0.22));
  vec3 c = mix(vec3(0.78, 0.84, 0.93), vec3(0.95, 0.97, 1.0), n);
  c *= 0.965 + 0.035 * sin(x * 42.0);                                   // groomed corduroy
  float g0 = min(abs(abs(x) - 0.22), abs(abs(abs(x) - uLaneWidth) - 0.22));
  c *= 1.0 - 0.1 * (1.0 - smoothstep(0.0, 0.06, g0));                    // carved board tracks
  float bank = smoothstep(uHalfWidth - 0.5, uHalfWidth + 0.4, abs(x));
  c = mix(c, vec3(0.99, 1.0, 1.0), bank * 0.7);                          // snow banks at the edges
  c += step(0.996, hash21(floor(vec2(x * 50.0, zz * 50.0)))) * 0.5;     // sparkle
  return c;
}
float laneLine(float x) { return abs(abs(x) - uLaneWidth * 0.5); }
vec3 lin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
vec2 cells(vec2 p) {
  // distance to the nearest and second-nearest cell centre (basalt columns from above)
  vec2 i = floor(p); vec2 f = fract(p);
  float d1 = 8.0; float d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = vec2(hash21(i + g), hash21(i + g + 17.0)) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return vec2(d1, d2);
}
vec3 volcanoDeck(float x, float zz) {
  // black basalt columns seen from above, hot seams between them, lava creeping in at the edges
  vec2 cc = cells(vec2(x * 1.1, zz * 0.55));
  float seam = 1.0 - smoothstep(0.0, 0.07, cc.y - cc.x);
  vec3 c = mix(vec3(0.13, 0.11, 0.1), vec3(0.24, 0.2, 0.18), fbm(vec2(x * 1.3, zz * 0.4))) * (0.85 + 0.3 * cc.x);
  float heat = 0.55 + 0.45 * sin(zz * 0.3 + uTime * 2.0 + x);
  c = mix(c, vec3(0.05, 0.03, 0.02), seam * 0.8);
  c += vec3(0.9, 0.3, 0.05) * seam * heat * smoothstep(0.35, 0.7, noise2(vec2(x * 0.5, zz * 0.12)));
  float edge = smoothstep(uHalfWidth - 0.55, uHalfWidth + 0.1, abs(x));
  c = mix(c, vec3(1.25, 0.6, 0.18) * (0.75 + 0.25 * heat), edge * 0.9);
  c += vec3(0.8, 0.3, 0.05) * (1.0 - smoothstep(0.0, 0.05, laneLine(x))) * 0.45;
  return c;
}
vec3 autumnDeck(float x, float zz) {
  // an old country road: worn asphalt, white dashes, fallen leaves drifting across
  vec3 c = mix(vec3(0.17, 0.17, 0.18), vec3(0.25, 0.24, 0.23), fbm(vec2(x * 2.0, zz * 0.5)));
  float dash = step(0.5, fract(zz / 6.0)) * (1.0 - smoothstep(0.04, 0.07, laneLine(x)));
  c = mix(c, vec3(0.92, 0.9, 0.84), dash * 0.85);
  vec2 lp = vec2(x * 4.0, zz * 4.0);
  float ang = hash21(floor(lp) + 3.0) * 6.283;
  vec2 lq = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * (fract(lp) - 0.5);
  float leaf = step(0.9, hash21(floor(lp))) * (1.0 - smoothstep(0.8, 1.0, length(lq / vec2(0.3, 0.14))));
  float hue = hash21(floor(lp) + 7.0);
  vec3 lc = hue < 0.33 ? vec3(0.75, 0.16, 0.08) : hue < 0.66 ? vec3(0.92, 0.48, 0.1) : vec3(0.95, 0.75, 0.15);
  float verge = smoothstep(uHalfWidth - 0.35, uHalfWidth + 0.1, abs(x));
  c = mix(c, lc, leaf * (0.75 + verge * 0.25));
  c = mix(c, mix(vec3(0.5, 0.3, 0.1), vec3(0.75, 0.42, 0.12), noise2(vec2(x * 6.0, zz * 2.0))), verge);
  return c;
}
vec3 cityDeck(float x, float zz) {
  // asphalt, lane dashes, a zebra crossing every block, manholes, a kerb at the edge
  vec3 c = mix(vec3(0.13, 0.13, 0.15), vec3(0.2, 0.2, 0.22), fbm(vec2(x * 3.0, zz * 0.8)));
  c *= 0.92 + 0.08 * step(0.5, hash21(floor(vec2(x * 30.0, zz * 30.0))));
  float dash = step(0.45, fract(zz / 5.0)) * (1.0 - smoothstep(0.05, 0.08, laneLine(x)));
  c = mix(c, vec3(0.95), dash * 0.9);
  float block = fract(zz / 90.0);
  float zebra = step(block, 0.05) * step(0.5, fract(x * 1.4)) * step(abs(x), uHalfWidth - 0.4);
  c = mix(c, vec3(0.93), zebra * 0.9);
  vec2 mh = vec2(abs(x) - uLaneWidth, fract(zz / 37.0) * 37.0 - 18.0);
  c = mix(c, vec3(0.1, 0.1, 0.11), (1.0 - smoothstep(0.32, 0.36, length(mh))) * step(0.1, length(mh) - 0.0));
  float kerb = smoothstep(uHalfWidth - 0.32, uHalfWidth - 0.28, abs(x));
  c = mix(c, vec3(0.55, 0.55, 0.57) * (0.9 + 0.1 * step(0.5, fract(zz * 0.8))), kerb);
  return c;
}
vec3 desertDeck(float x, float zz) {
  // sun-bleached highway, double yellow line, cracks, sand blown across
  vec3 c = mix(vec3(0.33, 0.31, 0.29), vec3(0.45, 0.42, 0.38), fbm(vec2(x * 1.5, zz * 0.3)));
  float crack = 1.0 - smoothstep(0.0, 0.025, abs(noise2(vec2(x * 2.5, zz * 0.9)) - 0.5));
  c *= 1.0 - crack * 0.35;
  float centre = (1.0 - smoothstep(0.035, 0.06, abs(abs(x - uLaneWidth * 0.5) - 0.09))) + (1.0 - smoothstep(0.035, 0.06, abs(abs(x + uLaneWidth * 0.5) - 0.09)));
  c = mix(c, vec3(0.95, 0.75, 0.2), clamp(centre, 0.0, 1.0) * 0.85);
  float sand = smoothstep(0.45, 0.75, fbm(vec2(x * 0.6 + zz * 0.05, zz * 0.12))) + smoothstep(uHalfWidth - 0.9, uHalfWidth, abs(x));
  c = mix(c, mix(vec3(0.82, 0.62, 0.38), vec3(0.93, 0.76, 0.5), noise2(vec2(x * 8.0, zz * 3.0))), clamp(sand, 0.0, 1.0));
  return c;
}
vec3 moonDeck(float x, float zz) {
  // metal deck plates, rivets, blue lane guides, hazard stripes at the edges
  vec2 q = vec2(x / (uLaneWidth * 0.5), zz / 3.0);
  vec2 f = fract(q);
  vec3 c = mix(vec3(0.28, 0.29, 0.32), vec3(0.38, 0.39, 0.42), hash21(floor(q)));
  c *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.03, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))));
  vec2 rv = (abs(f - 0.5) - 0.44) * vec2(uLaneWidth * 0.5, 3.0);
  c += (1.0 - smoothstep(0.025, 0.045, length(rv))) * 0.25;                // a rivet in each corner
  float guide = 1.0 - smoothstep(0.02, 0.05, laneLine(x));
  float run = 0.5 + 0.5 * sin(zz * 0.6 - uTime * 8.0);
  c += vec3(0.25, 0.75, 1.0) * guide * (0.5 + 1.2 * run * run);
  float edge = smoothstep(uHalfWidth - 0.45, uHalfWidth - 0.4, abs(x));
  float stripe = step(0.5, fract((zz + x) * 0.8));
  c = mix(c, mix(vec3(0.08), vec3(0.95, 0.7, 0.1), stripe), edge);
  return c;
}
vec3 oceanDeck(float x, float zz) {
  // the road is sea: swell bands rolling towards you, foam, glints, rope lines with floats
  float sw = sin(zz * 0.35 + uTime * 2.4 + sin(x * 0.7) * 0.8) * 0.5 + 0.5;
  float n = fbm(vec2(x * 0.8 + uTime * 0.2, zz * 0.25 + uTime * 0.4));
  vec3 c = mix(vec3(0.02, 0.32, 0.48), vec3(0.1, 0.58, 0.68), sw * 0.6 + n * 0.4);
  float foam = smoothstep(0.78, 0.95, sw * 0.7 + n * 0.5);
  c = mix(c, vec3(0.9, 0.97, 1.0), foam * 0.7);
  c += step(0.985, hash21(floor(vec2(x * 25.0, zz * 8.0 + uTime * 6.0)))) * 0.6 * sw;
  float rope = 1.0 - smoothstep(0.015, 0.035, laneLine(x));
  float floats = (1.0 - smoothstep(0.05, 0.1, length(vec2(laneLine(x), (fract(zz / 2.0) - 0.5) * 2.0)))) ;
  c = mix(c, vec3(0.95, 0.95, 0.9), rope * 0.5);
  c = mix(c, mix(vec3(0.95, 0.25, 0.15), vec3(0.98), step(0.5, fract(zz / 4.0))), floats);
  c = mix(c, vec3(0.9, 0.96, 1.0), smoothstep(uHalfWidth - 0.3, uHalfWidth + 0.2, abs(x)) * 0.6);
  return c;
}
vec3 worldDeck(float x, float zz) {
  if (uWorldKind < 0.5) return snowDeck(x, zz);
  if (uWorldKind < 1.5) return lin(volcanoDeck(x, zz));
  if (uWorldKind < 2.5) return lin(autumnDeck(x, zz));
  if (uWorldKind < 3.5) return lin(cityDeck(x, zz));
  if (uWorldKind < 4.5) return lin(desertDeck(x, zz));
  if (uWorldKind < 5.5) return lin(moonDeck(x, zz));
  return lin(oceanDeck(x, zz));
}
void main() {
  float z = vEng.z; float x = vEng.x;
  vec3 col = mix(uDeckNear, uDeckFar, smoothstep(0.0, uFar * 0.7, z));
  float gz = (z + uScroll) / 6.2;
  float lineZ = 1.0 - smoothstep(0.0, fwidth(gz) * 1.5, min(fract(gz), 1.0 - fract(gz)));
  float nearFade = 1.0 - smoothstep(uFar * 0.25, uFar * 0.9, z);
  col += uGrid * lineZ * (0.16 + 0.34 * nearFade);
  float lane = abs(abs(x) - uLaneWidth * 0.5);
  col += uRail * (1.0 - smoothstep(0.0, 0.035 + fwidth(x) * 1.5, lane)) * 0.55;
  float rail = abs(abs(x) - uHalfWidth);
  float pulse = 1.0 + uRailPulse * 0.9 * smoothstep(0.75, 1.0, fract((z + uScroll) * 0.025 + uTime * 2.2));
  col += uRail * (exp(-rail * rail * 260.0) * 2.0 * pulse + exp(-rail * 5.0) * 0.12);
  col *= 1.0 - 0.88 * uBlackout;
  col += uSheen * (1.0 - smoothstep(0.0, 2.4, abs(x))) * 0.12 * (0.7 + 0.3 * sin(z * 0.08 - uTime * 2.0));
  if (uWorldA < 9000.0) {
    float wn = (noise2(vec2(x * 0.7, (z + uScroll) * 0.15)) - 0.5) * 9.0;
    float inW = smoothstep(-2.5, 2.5, z - uWorldA + wn) * (1.0 - smoothstep(-2.5, 2.5, z - uWorldB + wn));
    col = mix(col, worldDeck(x, z + uScroll), inW);
    float seam = exp(-pow((z - uWorldA + wn) / 1.4, 2.0)) + exp(-pow((z - uWorldB + wn) / 1.4, 2.0));
    col += vec3(0.55, 0.95, 1.0) * seam * 1.6;                          // the world materialising
  }
  col = applyFog(col, uFog, z, uFar);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- side terrain
export const TERRAIN_VERT = /* glsl */ `
${BEND_GLSL}
uniform float uScroll; uniform float uTime; uniform float uSide; uniform float uKindA; uniform float uKindB; uniform float uBlend; uniform float uInner; uniform float uFlat;
varying vec3 vEng; varying float vH;
${COMMON}
float terrainH(float kind, vec2 p, float edge) {
  float ridge = 1.0 - abs(noise2(p * 0.045) * 2.0 - 1.0);
  float h = 0.6 * sin(p.y * 0.05 + uTime * 0.6);                                               // void
  if (kind < 0.5) h = ridge * ridge * 9.0 + fbm(p * 0.08) * 4.0;                                // neon city hills
  else if (kind < 1.5) h = pow(ridge, 1.6) * 16.0 + fbm(p * 0.1) * 3.0;                         // snow peaks
  else if (kind < 2.5) h = 3.5 + 3.0 * sin(p.x * 0.08 + p.y * 0.05) * sin(p.y * 0.04);          // dunes
  else if (kind < 3.5) h = 0.8 + 0.9 * sin(p.y * 0.22 + uTime * 2.6 + p.x * 0.3) + 0.5 * sin(p.x * 0.5 - uTime * 1.7); // waves
  else if (kind < 4.5) h = ridge * 7.0 + fbm(p * 0.12) * 3.0 - 0.4;                             // lava ridges
  else if (kind < 5.5) h = fbm(p * 0.07) * 8.0 + 1.0;                                           // jungle hills
  else if (kind < 6.5) h = pow(abs(fract(p.x * 0.09 + p.y * 0.031) - 0.5) * 2.0, 2.0) * 12.0;   // crystals
  else if (kind < 7.5) h = 0.6 * sin(p.y * 0.05 + uTime * 0.6);                                 // void
  else if (kind < 8.5) h = floor(noise2(floor(p * 0.12)) * 4.0) * 3.0 + 1.0;                     // market blocks
  else if (kind < 9.5) h = fbm(p * 0.05) * 11.0 + pow(ridge, 2.0) * 5.0;                         // sakura mountains
  else if (kind < 10.5) h = smoothstep(0.42, 0.5, noise2(p * 0.03)) * 14.0 + fbm(p * 0.2) * 1.2; // canyon mesas
  else if (kind < 11.5) h = -2.5 + fbm(p * 0.05 + vec2(uTime * 0.1, 0.0)) * 5.0;                 // storm: clouds below
  else if (kind < 12.5) h = 0.0;                                                                 // mirror: flat
  else if (kind < 13.5) h = ridge * ridge * 5.0;                                                 // inverted: low hills
  else if (kind < 14.5) h = abs(sin(p.x * 0.15 + uTime * 0.8) * cos(p.y * 0.07)) * 9.0;          // kaleido facets
  else h = floor(hash21(floor(p * 0.15) + floor(uTime * 2.0)) * 5.0) * 2.5;                      // glitch blocks
  return edge * h;
}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float ax = abs(wp.x) - uInner;
  float edge = smoothstep(uFlat, uFlat + 9.0, ax);
  vec2 p = vec2(ax, -wp.z + uScroll);
  float h = mix(terrainH(uKindA, p, edge), terrainH(uKindB, p, edge), uBlend);
  wp.y += h;
  vH = h;
  vEng = vec3(wp.x, wp.y, -wp.z);
  wp.xyz = bendWorld(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const TERRAIN_FRAG = /* glsl */ `
uniform vec3 uFill; uniform vec3 uStroke; uniform vec3 uFog; uniform vec3 uCap; uniform vec3 uGlow;
uniform float uScroll; uniform float uFar; uniform float uCapH; uniform float uValleyGlow; uniform float uBlackout; uniform float uReal;
uniform float uWorldKind; uniform float uTime;
varying vec3 vEng; varying float vH;
${FRAG_COMMON}
void main() {
  vec2 g = vec2(vEng.x / 2.6, (vEng.z + uScroll) / 2.6);
  vec2 fw = fwidth(g) * 1.2;
  vec2 gl = 1.0 - smoothstep(vec2(0.0), fw, min(fract(g), 1.0 - fract(g)));
  float line = max(gl.x, gl.y);
  vec3 col = uFill * (0.55 + 0.06 * vH);
  if (uCapH > 0.1) col = mix(col, uCap, smoothstep(uCapH, uCapH + 2.0, vH));
  col += uStroke * line * (0.62 + 0.05 * vH) * smoothstep(0.0, 3.0, abs(vEng.x) - 5.7 + 1.0);
  col += uGlow * uValleyGlow * smoothstep(1.2, -0.4, vH) * 1.6;
  if (uReal > 0.001) {
    // real snowy mountains: lit slopes, rock on the steep faces, a dark pine belt at the foot
    vec3 nrm = normalize(cross(dFdx(vEng), dFdy(vEng)));
    nrm *= sign(nrm.y + 1e-4);
    float lam = 0.5 + 0.5 * clamp(dot(nrm, normalize(vec3(-0.35, 0.8, 0.45))), 0.0, 1.0);
    float steep = smoothstep(0.55, 0.85, 1.0 - nrm.y);
    vec2 wp = vec2(vEng.x, vEng.z + uScroll);
    vec3 real;
    float wk = uWorldKind;
    if (wk < 0.5) {
      real = mix(vec3(0.94, 0.96, 1.0), vec3(0.4, 0.44, 0.5), steep * 0.85) * lam;
      float pines = step(0.6, noise2(wp * 0.33)) * smoothstep(0.3, 1.5, vH) * (1.0 - smoothstep(5.0, 9.0, vH));
      real = mix(real, vec3(0.08, 0.17, 0.13) * (0.7 + 0.3 * lam), pines * 0.85);
    } else if (wk < 1.5) {
      // black basalt, lava in the valleys and in cracks down the slopes
      real = mix(vec3(0.14, 0.11, 0.1), vec3(0.24, 0.19, 0.16), noise2(wp * 0.5)) * lam;
      float crack = 1.0 - smoothstep(0.0, 0.04, abs(noise2(wp * 0.18) - 0.5));
      float flow = 0.6 + 0.4 * sin(wp.y * 0.2 - uTime * 1.5);
      real += vec3(1.0, 0.3, 0.04) * (crack * 0.9 * smoothstep(4.0, 0.5, vH) + smoothstep(1.0, -0.2, vH) * 1.6) * flow;
    } else if (wk < 2.5) {
      // woods in reds, oranges and golds, with green fields in the low ground
      float hue = noise2(wp * 0.21);
      vec3 leaves = hue < 0.4 ? vec3(0.62, 0.15, 0.07) : hue < 0.6 ? vec3(0.85, 0.42, 0.08) : hue < 0.75 ? vec3(0.9, 0.7, 0.15) : vec3(0.35, 0.42, 0.14);
      leaves *= 0.75 + 0.35 * noise2(wp * 1.7);
      vec3 field = mix(vec3(0.42, 0.5, 0.18), vec3(0.62, 0.55, 0.25), step(0.5, fract(wp.y * 0.05 + wp.x * 0.01)));
      real = mix(field, leaves, smoothstep(0.5, 1.6, vH)) * lam;
    } else if (wk < 3.5) {
      // city blocks: concrete with rows of lit windows on the steep faces, roofs on top
      vec3 conc = mix(vec3(0.16, 0.16, 0.2), vec3(0.26, 0.25, 0.3), noise2(floor(wp * 0.12)));
      vec2 wv = vec2((wp.x + wp.y) * 1.4, vH * 1.6);
      float win = step(0.45, hash21(floor(wv))) * step(0.25, fract(wv.x)) * step(0.3, fract(wv.y));
      real = conc * lam + vec3(1.0, 0.78, 0.42) * win * steep * 0.9;
    } else if (wk < 4.5) {
      // sand and red rock: ripples on the flats, strata on the cliffs
      vec3 sand = mix(vec3(0.82, 0.6, 0.36), vec3(0.92, 0.74, 0.48), noise2(wp * 0.4));
      sand *= 0.94 + 0.06 * sin(wp.y * 3.0 + wp.x * 1.2);
      vec3 rock = mix(vec3(0.55, 0.25, 0.13), vec3(0.75, 0.4, 0.22), 0.5 + 0.5 * sin(vH * 4.0));
      real = mix(sand, rock, max(steep, smoothstep(5.0, 8.0, vH))) * lam;
    } else if (wk < 5.5) {
      // grey regolith pocked with craters
      vec2 cell = floor(wp * 0.08);
      vec2 cf = fract(wp * 0.08) - 0.5 - (vec2(hash21(cell), hash21(cell + 3.0)) - 0.5) * 0.5;
      float r = length(cf) / (0.15 + 0.25 * hash21(cell + 7.0));
      float crater = (smoothstep(1.0, 0.7, r) * 0.25) - (smoothstep(1.25, 1.0, r) - smoothstep(1.0, 0.85, r)) * -0.25;
      real = mix(vec3(0.34, 0.34, 0.36), vec3(0.6, 0.6, 0.62), noise2(wp * 0.7)) * lam * (1.0 - crater * 0.6);
    } else {
      // open water: deep blue, whitecaps on the crests
      real = mix(vec3(0.02, 0.22, 0.38), vec3(0.08, 0.45, 0.6), smoothstep(-0.5, 1.8, vH)) * (0.75 + 0.35 * lam);
      real = mix(real, vec3(0.92, 0.97, 1.0), smoothstep(1.4, 2.0, vH) * step(0.45, noise2(wp * 0.8)));
    }
    if (wk > 0.5) real = pow(max(real, vec3(0.0)), vec3(2.2));
    real *= 0.96 + 0.04 * noise2(wp * 2.0);
    col = mix(col, real, uReal);
  }
  col *= 1.0 - 0.9 * uBlackout;
  col = applyFog(col, uFog * (1.0 - 0.85 * uBlackout), vEng.z, uFar);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- neon boxes (instanced obstacles)
// Per instance: iPos (centre, engine space), iSize, iFill, iEdge, iData (x = pattern, y = glow, z = mirror alpha)
export const BOX_VERT = /* glsl */ `
${BEND_GLSL}
attribute vec3 iPos; attribute vec3 iSize; attribute vec3 iFill; attribute vec3 iEdge; attribute vec3 iData;
uniform float uMirror;
varying vec3 vLocal; varying vec3 vSize; varying vec3 vFill; varying vec3 vEdge; varying vec3 vData; varying vec3 vNormalE; varying vec3 vEng;
void main() {
  vLocal = position; vSize = iSize; vFill = iFill; vEdge = iEdge; vData = iData;
  vNormalE = vec3(normal.x, normal.y, -normal.z);
  vec3 p = vec3(position.x, position.y, -position.z) * iSize + iPos; // engine space
  if (uMirror > 0.5) p.y = -p.y;
  vEng = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(bendWorld(vec3(p.x, p.y, -p.z)), 1.0);
}`;

export const BOX_FRAG = /* glsl */ `
uniform vec3 uFog; uniform float uFar; uniform float uMirror; uniform float uTime; uniform float uHalfWidth;
uniform float uBlackout; uniform float uBeatGlow;
varying vec3 vLocal; varying vec3 vSize; varying vec3 vFill; varying vec3 vEdge; varying vec3 vData; varying vec3 vNormalE; varying vec3 vEng;
${FRAG_COMMON}
float chevrons(vec2 uv, float w, float dir) {
  // three chevrons across the face; dir = 1 up, -1 down
  float best = 0.0;
  for (int k = -1; k <= 1; k++) {
    float cx = float(k) * 0.3;
    float dx = abs(uv.x - cx);
    float y = dir > 0.0 ? uv.y - (0.62 - dx * 1.1) : uv.y - (0.38 + dx * 1.1);
    best = max(best, step(dx, 0.12) * (1.0 - smoothstep(w * 0.6, w, abs(y))));
  }
  return best;
}
void main() {
  if (uMirror > 0.5 && (abs(vEng.x) > uHalfWidth || vEng.y < -3.5)) discard;
  vec3 a = abs(vLocal);
  vec3 n = abs(vNormalE);
  // distance (m) to the nearest edge of the current face
  vec3 dm = (0.5 - a) * vSize;
  float d = n.x > 0.5 ? min(dm.y, dm.z) : n.y > 0.5 ? min(dm.x, dm.z) : min(dm.x, dm.y);
  float edge = 1.0 - smoothstep(0.035, 0.085, d);
  float halo = exp(-d * 9.0) * 0.45;
  float light = 0.55 + 0.45 * max(dot(normalize(vNormalE), normalize(vec3(0.3, 0.8, -0.5))), 0.0);
  vec3 col = vFill * light;
  float front = step(0.5, -vNormalE.z);
  vec2 uv = vec2(vLocal.x, vLocal.y + 0.5);
  float pattern = vData.x;
  if (pattern > 10.5) {
    // real worlds: 11 ice, 12 timber (vFill = wood), 13 painted vehicle (vFill = paint), 14 basalt with
    // lava seams, 15 concrete, 16 sandstone, 17 metal panel (vFill = paint), 18 hay, 19 banded paint.
    // vData.y = how much snow lies on top.
    if (uMirror > 0.5) discard;
    float lam = 0.42 + 0.58 * max(dot(normalize(vNormalE), normalize(vec3(0.35, 0.8, -0.45))), 0.0);
    float top = step(0.5, vNormalE.y) * vData.y;
    float yy0 = vLocal.y + 0.5;
    vec3 c;
    if (pattern > 13.5) {
      if (pattern < 14.5) {
        vec2 q = vec2(vLocal.x * vSize.x + vLocal.z * vSize.z, vLocal.y * vSize.y) * 1.6;
        vec2 w = q + 0.35 * vec2(sin(q.y * 1.9), sin(q.x * 2.1));
        vec2 f = abs(fract(w) - 0.5);
        float seam = 1.0 - smoothstep(0.0, 0.06, 0.5 - max(f.x, f.y));
        c = mix(vec3(0.006, 0.004, 0.004), vec3(0.03, 0.02, 0.015), noise2(vEng.xy * 2.0 + vEng.z)) * lam;
        c += vFill * seam * (1.3 + 0.5 * sin(uTime * 3.0 + vEng.z));
      } else if (pattern < 15.5) {
        c = mix(vec3(0.21, 0.21, 0.23), vec3(0.43, 0.41, 0.4), noise2(vEng.xy * 3.0 + vEng.z * 2.0)) * lam;
        c *= 0.9 + 0.1 * smoothstep(0.0, 0.4, yy0);
        c = mix(c, vFill * lam, step(0.72, yy0) * step(yy0, 0.84) * step(0.5, fract((vLocal.x + vLocal.z) * 4.0)));
      } else if (pattern < 16.5) {
        float strata = 0.5 + 0.5 * sin(yy0 * vSize.y * 9.0 + noise2(vEng.xz * 2.0) * 2.0);
        c = mix(vFill * 0.75, vFill * 1.1, strata * 0.6 + 0.4 * noise2(vEng.xy * 4.0)) * lam;
      } else if (pattern < 17.5) {
        vec2 pq = vec2((vLocal.x + vLocal.z) * 2.0, yy0 * vSize.y * 1.2);
        vec2 pf = fract(pq);
        c = vFill * lam * (0.85 + 0.15 * hash21(floor(pq)));
        c *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.04, min(min(pf.x, 1.0 - pf.x), min(pf.y, 1.0 - pf.y))));
        c = mix(c, mix(vec3(0.004), vec3(0.89, 0.46, 0.006), step(0.5, fract((vLocal.x + vLocal.z + yy0) * 5.0))), step(yy0, 0.12));
        c += vec3(0.3, 0.8, 1.0) * (1.0 - smoothstep(0.0, 0.03, abs(yy0 - 0.86))) * 1.4;
      } else if (pattern < 18.5) {
        float strands = 0.5 + 0.5 * sin((vLocal.x + vLocal.z) * 90.0 + noise2(vEng.xy * 9.0) * 6.0);
        c = mix(vec3(0.49, 0.27, 0.036), vec3(0.85, 0.58, 0.12), strands * 0.6 + 0.4 * noise2(vEng.xz * 7.0)) * lam;
        c *= 1.0 - 0.45 * (1.0 - smoothstep(0.02, 0.04, abs(fract(yy0 * vSize.y * 0.9) - 0.5) - 0.42));
      } else {
        float band = step(0.5, fract(yy0 * max(2.0, vSize.y * 1.4)));
        c = mix(vFill, vec3(0.96), band) * lam;
        c += (1.0 - smoothstep(0.02, 0.09, d)) * 0.15;
      }
      c = mix(c, vec3(0.97, 0.99, 1.0), top);
      c = applyFog(c, uFog, vEng.z, uFar);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    if (pattern < 11.5) {
      float cr = 1.0 - smoothstep(0.0, 0.035, abs(noise2(vLocal.xy * vSize.xy * 1.6 + vLocal.z * 3.0) - 0.5));
      c = mix(vec3(0.42, 0.7, 0.9), vec3(0.86, 0.95, 1.0), 0.35 + 0.65 * noise2(vEng.xy * 1.7)) * lam + cr * 0.3;
      c += (1.0 - smoothstep(0.02, 0.09, d)) * 0.4;
      c = mix(c, vec3(0.97, 0.99, 1.0), top * 0.75);
      if (vData.y < 0.5) c = mix(c, vec3(0.86, 0.95, 1.0) * lam, step(0.5, vNormalE.y) * 0.5);
    } else if (pattern < 12.5) {
      float rings = 0.5 + 0.5 * sin((vLocal.y + 0.5) * vSize.y * 17.0);
      c = mix(vFill * 0.7, vFill * 1.1, rings * 0.55 + 0.45 * noise2(vEng.xz * 5.0 + vEng.y)) * lam;
      c = mix(c, vec3(0.96, 0.98, 1.0), top);
    } else {
      float yy = vLocal.y + 0.5;
      float zm = vLocal.z * vSize.z;
      float sideF = step(0.5, n.x);
      c = vFill * lam;
      float win = sideF * step(0.5, yy) * step(yy, 0.78) * step(0.18, fract(zm / 2.2)) + front * step(0.5, yy) * step(yy, 0.82) * step(abs(vLocal.x), 0.4);
      c = mix(c, vec3(0.07, 0.11, 0.17) + 0.18 * lam, clamp(win, 0.0, 1.0));
      c = mix(c, vec3(0.07), step(yy, 0.15));
      c = mix(c, vec3(0.96, 0.98, 1.0), top);
      c += front * (1.0 - smoothstep(0.06, 0.1, length(vec2(abs(vLocal.x) - 0.32, (yy - 0.3) * 1.3)))) * 1.6;
    }
    c = applyFog(c, uFog, vEng.z, uFar);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  float mark = 0.0;
  if (pattern > 0.5 && pattern < 1.5) mark = chevrons(uv, 0.05, 1.0) * front;                 // jump
  else if (pattern > 1.5 && pattern < 2.5) mark = chevrons(uv, 0.05, -1.0) * front;           // slide
  else if (pattern > 2.5 && pattern < 3.5) mark = front * (1.0 - smoothstep(0.03, 0.06, abs(vLocal.x))) * step(0.12, uv.y) * step(uv.y, 0.88); // dodge spine
  else if (pattern > 4.5 && pattern < 6.5) {
    // light-train: a lit window band down both sides, a windscreen and lamps on the front
    float yy = vLocal.y + 0.5;
    float zm = vLocal.z * vSize.z;
    float sideF = step(0.5, n.x);
    float win = sideF * step(0.46, yy) * step(yy, 0.76) * step(0.2, fract(zm / 2.3));
    float door = sideF * step(0.08, yy) * step(yy, 0.8) * (1.0 - smoothstep(0.04, 0.08, abs(fract(zm / 9.2) - 0.5)));
    float screen = front * step(0.5, yy) * step(yy, 0.84) * step(abs(vLocal.x), 0.4);
    float lamp = front * (1.0 - smoothstep(0.07, 0.11, length(vec2(abs(vLocal.x) - 0.32, (yy - 0.2) * 1.3))));
    mark = win * 0.5 + door * 0.35 + screen * 0.45 + lamp * (pattern > 5.5 ? 3.2 : 0.9);
  } else if (pattern > 6.5 && pattern < 7.5) {
    // hover-car: a canopy stripe and tail lights on the face you see
    float yy = vLocal.y + 0.5;
    mark = front * (step(0.55, yy) * step(yy, 0.8) * step(abs(vLocal.x), 0.36) * 0.4);
    mark += front * (1.0 - smoothstep(0.05, 0.09, length(vec2(abs(vLocal.x) - 0.38, (yy - 0.3) * 1.6)))) * 1.4;
  } else if (pattern > 9.5 && pattern < 10.5) {
    // hologram decoy: rolling scanlines
    mark = step(0.55, fract(vEng.y * 4.0 - uTime * 6.0)) * 0.45;
  } else if (pattern > 8.5 && pattern < 9.5) {
    // ramp: arrows climbing the slope
    float slope = step(0.3, vNormalE.y);
    float cz = fract(vLocal.z * 3.0 + abs(vLocal.x) * 1.1 + uTime * 1.6);
    mark = slope * step(0.72, cz) * step(abs(vLocal.x), 0.42);
  }
  col *= 1.0 - 0.85 * uBlackout;
  col += vEdge * (edge * 2.6 * mix(1.0, uBeatGlow, uBlackout) + halo * (1.0 - 0.7 * uBlackout)) * vData.y;
  col += mix(vEdge, vec3(1.0), 0.55) * mark * 1.8;
  if (pattern > 2.5 && pattern < 3.5) col += vEdge * step(0.47, vLocal.y) * 0.9; // glowing cap
  col = applyFog(col, uFog, vEng.z, uFar);
  float alpha = 1.0;
  if (uMirror > 0.5) { alpha = vData.z * (1.0 - smoothstep(0.0, 3.0, -vEng.y)); col *= alpha; }
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- phase gates (glass, instanced)
export const GATE_FRAG = /* glsl */ `
uniform vec3 uFog; uniform float uFar; uniform float uTime;
varying vec3 vLocal; varying vec3 vSize; varying vec3 vFill; varying vec3 vEdge; varying vec3 vData; varying vec3 vNormalE; varying vec3 vEng;
void main() {
  vec3 a = abs(vLocal);
  vec3 n = abs(vNormalE);
  vec3 dm = (0.5 - a) * vSize;
  float d = n.x > 0.5 ? min(dm.y, dm.z) : n.y > 0.5 ? min(dm.x, dm.z) : min(dm.x, dm.y);
  float edge = 1.0 - smoothstep(0.04, 0.1, d);
  float matched = vData.y;
  vec2 uv = vec2(vLocal.x, vLocal.y);
  float diamond = abs(abs(uv.x) * 1.6 + abs(uv.y) * 2.2 - 0.32);
  float emblem = (1.0 - smoothstep(0.015, 0.04, diamond)) * step(0.5, -vNormalE.z);
  float scan = 0.5 + 0.5 * sin(vLocal.y * 40.0 - uTime * 6.0);
  vec3 col = vFill * (0.35 + 0.25 * scan) + vEdge * edge * (2.2 + matched * 1.5) + mix(vEdge, vec3(1.0), 0.6) * emblem * (1.4 + matched);
  float alpha = clamp(0.28 + edge * 0.7 + emblem * 0.6, 0.0, 1.0);
  float fog = smoothstep(uFar * 0.5, uFar, vEng.z);
  gl_FragColor = vec4(col * (1.0 - fog), alpha * (1.0 - fog));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- floor decals: chasms + boost pads
export const DECAL_VERT = /* glsl */ `
${BEND_GLSL}
attribute vec3 iPos; attribute vec3 iSize; attribute vec3 iColor; attribute float iKind;
varying vec2 vUv; varying vec3 vColor; varying float vKind; varying vec3 vEng; varying vec2 vSizeXZ;
void main() {
  vUv = uv; vColor = iColor; vKind = iKind; vSizeXZ = iSize.xz;
  vec3 p = vec3(position.x * iSize.x, 0.0, position.y * iSize.z) + iPos;
  vEng = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(bendWorld(vec3(p.x, p.y, -p.z)), 1.0);
}`;

export const DECAL_FRAG = /* glsl */ `
uniform vec3 uFog; uniform float uFar; uniform float uTime;
varying vec2 vUv; varying vec3 vColor; varying float vKind; varying vec3 vEng; varying vec2 vSizeXZ;
${FRAG_COMMON}
void main() {
  vec2 c = vUv - 0.5;
  vec2 m = (0.5 - abs(c)) * vSizeXZ; // metres to the edge
  float edgeD = min(m.x, m.y);
  vec3 col; float alpha;
  if (vKind < 0.5) {
    // chasm: a deep void with hot lips and jump chevrons on the near lip
    float depth = smoothstep(0.0, 1.2, edgeD);
    col = mix(vec3(0.05, 0.0, 0.03), vec3(0.0), depth) + vColor * (1.0 - smoothstep(0.03, 0.14, edgeD)) * 3.0;
    float nearLip = 1.0 - smoothstep(0.0, 0.9, (vUv.y) * vSizeXZ.y);
    float chev = 1.0 - smoothstep(0.05, 0.1, abs(fract(vEng.x * 1.2) - 0.5 + (vUv.y * vSizeXZ.y - 0.45) * 0.8));
    col += vec3(1.0, 0.85, 0.3) * chev * nearLip * step(0.1, edgeD) * 1.6;
    alpha = 1.0;
  } else if (vKind > 3.5 && vKind < 4.5) {
    // pop-up warning: the floor glows and cracks where a pillar is about to rise
    float r = length(c * vec2(1.0, vSizeXZ.y / max(vSizeXZ.x, 0.01)));
    float crack = 1.0 - smoothstep(0.02, 0.05, abs(sin(atan(c.y, c.x) * 5.0 + r * 9.0) * r));
    float glow = 1.0 - smoothstep(0.0, 0.5, r);
    col = vColor * (glow * 1.4 + crack * glow * 2.2);
    alpha = glow * 0.9;
  } else if (vKind > 10.5) {
    // a whirlpool in the sea (Ocean World): spiralling foam, dark water at the eye
    vec2 q = c * vSizeXZ / max(vSizeXZ.x, vSizeXZ.y);
    float r = length(q);
    float a = atan(q.y, q.x);
    float spiral = 0.5 + 0.5 * sin(a * 3.0 + r * 30.0 - uTime * 6.0);
    col = mix(vec3(0.0, 0.05, 0.1), vec3(0.1, 0.45, 0.6), smoothstep(0.0, 0.5, r));
    col = mix(col, vec3(0.9, 0.97, 1.0), spiral * smoothstep(0.08, 0.4, r) * 0.6);
    alpha = 1.0;
  } else if (vKind > 9.5) {
    // a plain pit (roadworks, a ditch, a crater): the ground's colour at the lip, dark walls
    float depth = smoothstep(0.0, 1.0, edgeD);
    col = mix(vColor * 0.7, vec3(0.015), depth);
    col += vColor * (1.0 - smoothstep(0.02, 0.1, edgeD)) * 0.6;
    alpha = 1.0;
  } else if (vKind > 8.5) {
    // a lava pit (Volcano World): black crust at the lip, molten rock churning below
    float depth = smoothstep(0.0, 0.8, edgeD);
    float churn = fbm(vec2(vEng.x * 1.3, vEng.z * 0.6 + uTime * 0.6));
    vec3 lava = mix(vec3(1.0, 0.25, 0.02), vec3(1.6, 0.85, 0.2), churn) * (0.8 + 0.2 * sin(uTime * 4.0 + vEng.z));
    col = mix(vec3(0.08, 0.05, 0.04), lava, depth);
    alpha = 1.0;
  } else if (vKind > 7.5) {
    // crevasse (real snow world, M9): a snowy lip, icy blue walls, darkness below
    float depth = smoothstep(0.0, 1.1, edgeD);
    col = mix(vec3(0.5, 0.78, 0.95), vec3(0.01, 0.04, 0.09), depth);
    col += vec3(0.95, 0.98, 1.0) * (1.0 - smoothstep(0.02, 0.12, edgeD)) * 1.1;
    alpha = 1.0;
  } else if (vKind > 6.5) {
    // collapsing slab (M9): seams round the slab, cracks spread out from the middle and glow
    // hotter as it is about to fall (vColor.r carries how far along it is)
    float k = clamp(vColor.r, 0.0, 1.0);
    vec2 q = vUv * vSizeXZ * 0.85;
    vec2 w = q + 0.32 * vec2(sin(q.y * 2.3 + 1.7), sin(q.x * 2.9 + 0.4));
    vec2 f = abs(fract(w) - 0.5);
    float r = length(c * 2.0);
    float grow = 1.0 - smoothstep(k * 1.35 - 0.2, k * 1.35, r);
    float lines = (1.0 - smoothstep(0.0, 0.05 + 0.05 * k, min(f.x, f.y))) * grow;
    float seam = 1.0 - smoothstep(0.02, 0.1, edgeD);
    float pulse = 0.7 + 0.3 * sin(uTime * 18.0);
    col = vec3(1.0, 0.36, 0.08) * (lines * (1.2 + 2.6 * k) * pulse + seam * (0.5 + 2.2 * k));
    alpha = clamp(lines + seam, 0.0, 1.0) * (0.3 + 0.7 * k);
  } else if (vKind > 5.5) {
    // glitch tell: jittering blocks of corrupted colour
    vec2 gb = floor(vec2(vUv.x * 8.0, vUv.y * 6.0)) + floor(uTime * 8.0);
    float gn = fract(sin(dot(gb, vec2(12.9898, 78.233))) * 43758.5453);
    float on = step(0.48, gn);
    col = mix(vColor, vec3(1.0, 0.15, 0.45), step(0.75, gn)) * on * 1.8;
    alpha = on * 0.75;
  } else if (vKind > 4.5) {
    // headlight pool on the road ahead of an oncoming train
    float fall = 1.0 - smoothstep(0.0, 0.5, abs(c.x)) ;
    col = vColor * fall * (0.4 + 0.6 * vUv.y);
    alpha = fall * 0.6;
  } else {
    // boost pad: chevrons streaming forward
    float t = fract(vUv.y * vSizeXZ.y * 0.45 - uTime * 2.2);
    float chev = 1.0 - smoothstep(0.08, 0.16, abs(t - 0.5 - abs(c.x) * 0.9));
    col = vColor * (0.25 + chev * 2.4) + vec3(1.0) * (1.0 - smoothstep(0.02, 0.06, edgeD)) * 1.5;
    alpha = 0.55 + chev * 0.45;
  }
  float fog = smoothstep(uFar * 0.5, uFar, vEng.z);
  gl_FragColor = vec4(col * (1.0 - fog), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- fresnel glow (craft parts, shards, shield, hand)
export const FRESNEL_VERT = /* glsl */ `
${BEND_GLSL}
varying vec3 vN; varying vec3 vV; varying vec3 vWorld;
void main() {
  #ifdef USE_INSTANCING
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  #else
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
  #endif
  vWorld = wp.xyz;
  vV = normalize(cameraPosition - wp.xyz);
  wp.xyz = bendWorld(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const FRESNEL_FRAG = /* glsl */ `
uniform vec3 uCore; uniform vec3 uRim; uniform float uPower; uniform float uOpacity; uniform float uRimBoost; uniform float uIridescent; uniform float uTime;
varying vec3 vN; varying vec3 vV; varying vec3 vWorld;
void main() {
  float f = pow(1.0 - clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), uPower);
  vec3 rim = uRim;
  if (uIridescent > 0.5) {
    float h = f * 2.4 + uTime * 0.25 + vWorld.y * 0.6;
    rim = 0.55 + 0.45 * cos(6.2831 * (h + vec3(0.0, 0.33, 0.67)));
    rim *= 1.6;
  }
  vec3 col = mix(uCore, rim * uRimBoost, f);
  gl_FragColor = vec4(col, uOpacity * (0.35 + 0.65 * f));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- LUMEN coin (M9): minted gold, milled edge, embossed L on a glowing core
export const COIN_VERT = /* glsl */ `
${BEND_GLSL}
varying vec3 vN; varying vec3 vV; varying vec3 vLocal; varying vec3 vLN;
void main() {
  vLocal = position; vLN = normal;
  #ifdef USE_INSTANCING
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  #else
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
  #endif
  vV = normalize(cameraPosition - wp.xyz);
  wp.xyz = bendWorld(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const COIN_FRAG = /* glsl */ `
uniform float uTime; uniform float uRadius; uniform vec3 uGlow;
varying vec3 vN; varying vec3 vV; varying vec3 vLocal; varying vec3 vLN;
// a cheap studio "environment" so the metal reads as polished gold without an env map
vec3 studio(vec3 r) {
  float up = r.y * 0.5 + 0.5;
  vec3 e = mix(vec3(0.12, 0.06, 0.02), vec3(1.0, 0.88, 0.6), smoothstep(0.3, 0.8, up));
  e += vec3(1.3, 1.1, 0.8) * pow(max(0.0, dot(r, normalize(vec3(-0.45, 0.7, 0.55)))), 18.0);
  return e;
}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  vec3 gold = vec3(1.0, 0.74, 0.3);
  vec3 metal = gold * studio(reflect(-v, n)) * 1.15 + gold * 0.12;
  vec3 col;
  if (abs(vLN.z) > 0.5) {
    vec2 p = vLocal.xy / uRadius;
    if (vLN.z < 0.0) p.x = -p.x; // the back face reads the right way round too
    float r = length(p);
    float lip = smoothstep(0.83, 0.87, r);
    float groove = smoothstep(0.76, 0.8, r) * (1.0 - smoothstep(0.8, 0.84, r));
    float sun = 0.86 + 0.14 * sin(atan(p.y, p.x) * 40.0);
    col = metal * mix(sun, 1.2, lip) * (1.0 - groove * 0.6);
    // the light core with an embossed L
    vec2 q = p / 0.44;
    float lv = step(-0.4, q.x) * step(q.x, -0.08) * step(-0.52, q.y) * step(q.y, 0.56);
    float lh = step(-0.4, q.x) * step(q.x, 0.44) * step(-0.52, q.y) * step(q.y, -0.22);
    float L = max(lv, lh);
    float core = 1.0 - smoothstep(0.4, 0.46, r);
    float ring = smoothstep(0.38, 0.44, r) * (1.0 - smoothstep(0.44, 0.5, r));
    vec3 light = uGlow * (1.7 + 0.35 * sin(uTime * 6.0)) * (1.0 - 0.55 * smoothstep(0.0, 0.44, r));
    col = mix(col, light, core * (1.0 - L));
    col = mix(col, metal * 1.25, core * L);
    col *= 1.0 - ring * 0.55;
  } else {
    // milled edge
    float a = atan(vLocal.y, vLocal.x);
    float mill = 0.55 + 0.45 * step(0.5, fract(a * 9.549));
    col = metal * mill * 0.9;
  }
  col += gold * pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 3.0) * 0.5;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- particles + weather (points)
export const POINTS_VERT = /* glsl */ `
${BEND_GLSL}
attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
uniform float uScale;
varying vec3 vColor; varying float vAlpha;
void main() {
  vColor = aColor; vAlpha = aAlpha;
  vec4 mv = viewMatrix * vec4(bendWorld((modelMatrix * vec4(position, 1.0)).xyz), 1.0);
  gl_PointSize = clamp(aSize * uScale / max(0.5, -mv.z), 1.0, 96.0);
  gl_Position = projectionMatrix * mv;
}`;

export const POINTS_FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  float a = smoothstep(0.5, 0.0, r) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * a * 2.2, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const WEATHER_VERT = /* glsl */ `
${BEND_GLSL}
attribute vec4 aSeed;
uniform float uTime; uniform float uKind; uniform float uScale; uniform float uSpeed; uniform vec3 uCam;
varying float vAlpha; varying float vKind;
void main() {
  // box around the camera: x ±20, y 0..16, z (engine) 0..90
  vec3 p = aSeed.xyz;
  float t = uTime;
  vec3 pos;
  if (uKind < 1.5) { pos = vec3(p.x + sin(t * 0.7 + aSeed.w * 6.0) * 0.8, mod(p.y - t * (1.4 + aSeed.w), 16.0), mod(p.z - t * uSpeed * 0.5, 90.0)); }            // snow
  else if (uKind < 2.5) { pos = vec3(mod(p.x + t * 9.0, 40.0) - 20.0, p.y * 0.25, mod(p.z - t * uSpeed * 0.7, 90.0)); }                                       // sand
  else if (uKind < 3.5) { pos = vec3(p.x, p.y * 0.18, mod(p.z - t * uSpeed * 1.1, 90.0)); }                                                                    // spray
  else if (uKind < 4.5) { pos = vec3(p.x + sin(t + aSeed.w * 9.0), mod(p.y + t * (1.8 + aSeed.w * 2.0), 16.0), mod(p.z - t * uSpeed * 0.5, 90.0)); }         // embers
  else if (uKind < 5.5) { pos = vec3(p.x + sin(t * 0.5 + aSeed.w * 7.0) * 1.5, p.y + sin(t * 0.8 + aSeed.w * 3.0), mod(p.z - t * uSpeed * 0.45, 90.0)); }   // spores
  else if (uKind < 6.5) { pos = vec3(p.x, p.y, mod(p.z - t * uSpeed * 0.6, 90.0)); }                                                                          // sparks
  else if (uKind < 7.5) { pos = vec3(p.x * 1.4, p.y * 1.2, mod(p.z - t * uSpeed * 2.4, 90.0)); }                                                            // warp
  else if (uKind < 8.5) { pos = vec3(p.x, mod(p.y - t * 24.0, 16.0), mod(p.z - t * uSpeed * 0.55, 90.0)); }                                                 // rain
  else if (uKind < 9.5) { pos = vec3(p.x + sin(t * 1.3 + aSeed.w * 6.0) * 1.6, mod(p.y - t * (0.9 + aSeed.w * 0.6), 16.0), mod(p.z - t * uSpeed * 0.42, 90.0)); } // petals
  else if (uKind < 10.5) { float a = t * 2.0 + aSeed.w * 6.28; pos = vec3(mod(p.x + t * 6.0, 40.0) - 20.0 + cos(a) * 1.5, p.y * 0.3 + sin(a) * 0.8, mod(p.z - t * uSpeed * 0.65, 90.0)); } // dust devils
  else { vec3 q = floor(p * 0.5 + floor(t * 4.0 + aSeed.w * 3.0)) * 2.0; pos = vec3(mod(q.x, 40.0) - 20.0, mod(q.y, 16.0), mod(q.z - t * uSpeed * 0.6, 90.0)); } // glitch pixels
  pos.x += uCam.x;
  vAlpha = smoothstep(90.0, 60.0, pos.z) * smoothstep(0.0, 6.0, pos.z);
  vKind = uKind;
  vec4 mv = viewMatrix * vec4(bendWorld(vec3(pos.x, pos.y, -pos.z)), 1.0);
  float size = uKind > 10.5 ? 1.8 : uKind > 8.5 ? 1.5 : uKind > 7.5 ? 1.2 : uKind > 6.5 ? 2.4 : uKind < 1.5 ? 1.6 : 1.1;
  gl_PointSize = clamp(size * uScale / max(0.5, -mv.z), 1.0, 40.0);
  gl_Position = projectionMatrix * mv;
}`;

export const WEATHER_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity;
varying float vAlpha; varying float vKind;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float shape = smoothstep(0.5, 0.05, length(c));
  if (vKind > 7.5 && vKind < 8.5) shape = (1.0 - smoothstep(0.03, 0.1, abs(c.x))) * (1.0 - smoothstep(0.3, 0.5, abs(c.y))); // rain streak
  else if (vKind > 10.5) shape = step(abs(c.x), 0.35) * step(abs(c.y), 0.35);                                           // glitch pixel
  float a = shape * vAlpha * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor * a * 1.6, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- trail ribbon
export const TRAIL_VERT = /* glsl */ `
attribute float aT; attribute float aSide; attribute vec3 aColor;
varying float vT; varying float vSide; varying vec3 vColor; varying float vZ;
void main() {
  vT = aT; vSide = aSide; vColor = aColor; vZ = -position.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

export const TRAIL_FRAG = /* glsl */ `
uniform float uStyle; uniform float uTime;
varying float vT; varying float vSide; varying vec3 vColor; varying float vZ;
void main() {
  float core = 1.0 - abs(vSide);
  // Short wake that dies out ~3 m behind the craft, never a bar down the screen.
  float a = pow(vT, 2.2) * smoothstep(0.0, 0.6, core) * smoothstep(-3.0, -0.3, vZ);
  if (uStyle > 0.5 && uStyle < 1.5) a *= step(0.45, fract(vT * 9.0 - uTime * 3.0)); // pulse dashes
  if (a < 0.005) discard;
  gl_FragColor = vec4(vColor * a * 1.5, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- post-processing (full-screen)
export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tInput; uniform vec2 uTexel; uniform float uThreshold;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tInput, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tInput, vUv + uTexel * vec2(1.0, -1.0)).rgb
         + texture2D(tInput, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tInput, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  float soft = clamp(l - uThreshold + 0.25, 0.0, 0.5);
  soft = soft * soft / 1.0;
  float w = max(soft, l - uThreshold) / max(l, 1e-4);
  gl_FragColor = vec4(min(c * w, vec3(12.0)), 1.0);
}`;

export const DOWN_FRAG = /* glsl */ `
uniform sampler2D tInput; uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(tInput, vUv).rgb * 4.0;
  s += texture2D(tInput, vUv - uTexel).rgb;
  s += texture2D(tInput, vUv + uTexel).rgb;
  s += texture2D(tInput, vUv + vec2(uTexel.x, -uTexel.y)).rgb;
  s += texture2D(tInput, vUv - vec2(uTexel.x, -uTexel.y)).rgb;
  gl_FragColor = vec4(s / 8.0, 1.0);
}`;

export const UP_FRAG = /* glsl */ `
uniform sampler2D tInput; uniform sampler2D tAdd; uniform vec2 uTexel; uniform float uAddWeight;
varying vec2 vUv;
void main() {
  vec2 h = uTexel * 0.5;
  vec3 s = texture2D(tInput, vUv + vec2(-h.x * 2.0, 0.0)).rgb;
  s += texture2D(tInput, vUv + vec2(-h.x, h.y)).rgb * 2.0;
  s += texture2D(tInput, vUv + vec2(0.0, h.y * 2.0)).rgb;
  s += texture2D(tInput, vUv + vec2(h.x, h.y)).rgb * 2.0;
  s += texture2D(tInput, vUv + vec2(h.x * 2.0, 0.0)).rgb;
  s += texture2D(tInput, vUv + vec2(h.x, -h.y)).rgb * 2.0;
  s += texture2D(tInput, vUv + vec2(0.0, -h.y * 2.0)).rgb;
  s += texture2D(tInput, vUv + vec2(-h.x, -h.y)).rgb * 2.0;
  gl_FragColor = vec4(s / 12.0 + texture2D(tAdd, vUv).rgb * uAddWeight, 1.0);
}`;

export const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uBloom; uniform float uHasBloom;
uniform float uAberration; uniform float uVignette; uniform float uSpeedLines; uniform float uTime; uniform vec2 uCenter;
uniform vec3 uFlashColor; uniform float uFlash; uniform float uChrono; uniform float uAspect;
uniform float uKaleido; uniform float uGlitch;
varying vec2 vUv;
${FRAG_COMMON}
void main() {
  vec2 uv = vUv;
  if (uKaleido > 0.001) {
    // kaleido rift: the outer ring of the view folds into a spinning 8-way mirror; the
    // centre (you and the road ahead) stays true so you can always read what is coming
    vec2 q = (uv - uCenter) * vec2(uAspect, 1.0);
    float r = length(q);
    float a = atan(q.y, q.x) + uTime * 0.5;
    float seg = 6.2831853 / 8.0;
    a = abs(mod(a, seg) - seg * 0.5);
    vec2 k = vec2(cos(a), sin(a)) * r / vec2(uAspect, 1.0) + uCenter;
    // only the sides fold: a central column (the road ahead and the runner) always stays true
    uv = mix(uv, k, smoothstep(0.3, 0.55, r) * smoothstep(0.3, 0.55, abs(q.x)) * uKaleido);
  }
  if (uGlitch > 0.001) {
    float band = floor(uv.y * 22.0) + floor(uTime * 8.0) * 13.0;
    uv.x += (hash11(band + 3.0) - 0.5) * 0.05 * step(0.84, hash11(band)) * uGlitch;
  }
  vec2 dir = uv - uCenter;
  vec3 col;
  if (uAberration > 0.001) {
    vec2 off = dir * uAberration;
    col = vec3(texture2D(tScene, uv + off).r, texture2D(tScene, uv).g, texture2D(tScene, uv - off).b);
  } else {
    col = texture2D(tScene, uv).rgb;
  }
  if (uHasBloom > 0.5) col += texture2D(tBloom, uv).rgb * uBloom;
  if (uSpeedLines > 0.01) {
    vec2 d = dir * vec2(uAspect, 1.0);
    float ang = atan(d.y, d.x);
    float rad = length(d);
    float lane = floor(ang * 38.0);
    float h = hash11(lane);
    float streak = step(0.72, h) * smoothstep(0.25, 0.75, rad) * step(0.5, fract(rad * 1.4 - uTime * (2.4 + h * 2.0) + h * 7.0));
    col += vec3(0.75, 0.95, 1.0) * streak * uSpeedLines * 0.35;
  }
  col = mix(col, col * vec3(0.55, 0.85, 1.25) + vec3(0.0, 0.03, 0.08), uChrono);
  col = mix(col, uFlashColor * 1.4, uFlash);
  float vig = smoothstep(1.15, 0.35, length(dir * vec2(uAspect * 0.85, 1.0)));
  col *= mix(1.0, vig, uVignette);
  // tiny dither against banding
  col += (hash21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
