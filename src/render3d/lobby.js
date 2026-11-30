import * as THREE from 'three';
import { createRunner, buildBoard } from './runner.js';
import { buildWeapon } from './underworld3d.js';
import { COMMON, FRAG_COMMON } from './shaders.js';

// The lobby (GAME-DESIGN §11): a rooftop above Lumen at night. Your runner idles in the rain
// next to their board; below, the city glows, hover-traffic streams past, searchlights sweep
// the clouds and the Drift highway runs to the horizon. Tapping to run dives off the roof.

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w;
}`;

const SKY_FRAG = /* glsl */ `
uniform float uTime; uniform float uHue;
vec3 hueShift(vec3 c, float a) { const vec3 k = vec3(0.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca); }
varying vec3 vDir;
${FRAG_COMMON}
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  float az = atan(d.x, -d.z);
  vec3 col = mix(vec3(0.42, 0.05, 0.36), vec3(0.10, 0.02, 0.22), smoothstep(-0.02, 0.18, e));
  col = mix(col, vec3(0.008, 0.006, 0.04), smoothstep(0.18, 0.7, e));
  // stars
  vec2 g = vec2(az * 140.0, e * 160.0);
  float h = hash21(floor(g));
  if (h > 0.986 && e > 0.12) col += vec3(0.9, 0.95, 1.0) * smoothstep(0.2, 0.0, length(fract(g) - 0.5)) * (0.5 + 0.5 * sin(uTime * (1.0 + h * 4.0) + h * 30.0));
  // aurora ribbons
  float band = sin(az * 3.0 + uTime * 0.12 + sin(az * 7.0 + uTime * 0.3) * 0.6);
  float aur = smoothstep(0.08, 0.0, abs(e - 0.32 - band * 0.06)) * smoothstep(0.15, 0.3, e);
  col += mix(vec3(0.0, 0.95, 0.8), vec3(0.75, 0.2, 1.0), 0.5 + 0.5 * sin(az * 2.0 + uTime * 0.2)) * aur * 0.55;
  // synthwave moon with scanlines
  vec2 mp = vec2(az + 0.35, e - 0.13);
  float r = length(mp);
  float disc = smoothstep(0.125, 0.12, r);
  float stripes = mp.y < 0.0 ? step(0.5 + mp.y * 5.0, fract(mp.y * 40.0)) : 1.0;
  vec3 moon = mix(vec3(1.0, 0.25, 0.75), vec3(1.0, 0.85, 0.45), clamp(mp.y * 4.0 + 0.5, 0.0, 1.0));
  col = mix(col, moon * 1.4, disc * stripes);
  col += vec3(1.0, 0.3, 0.7) * exp(-r * 10.0) * 0.35;
  // low clouds lit by the city from below
  float c = fbm(vec2(az * 4.0 + uTime * 0.01, e * 18.0));
  float cloud = smoothstep(0.55, 0.85, c) * smoothstep(0.32, 0.04, e) * step(0.0, e);
  col = mix(col, vec3(0.55, 0.12, 0.45) * (0.4 + c), cloud * 0.75);
  col += vec3(1.0, 0.2, 0.6) * exp(-max(e, 0.0) * 24.0) * 0.35; // city glow on the horizon
  if (e < 0.0) col = mix(vec3(0.10, 0.02, 0.14), vec3(0.03, 0.01, 0.06), smoothstep(0.0, -0.3, e));
  if (abs(uHue) > 0.001) col = max(hueShift(col, uHue), 0.0);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const BUILDING_VERT = /* glsl */ `
attribute vec3 iPos; attribute vec3 iSize; attribute vec3 iTint; attribute float iSeed;
varying vec3 vLocal; varying vec3 vSize; varying vec3 vN; varying vec3 vWorld; varying vec3 vTint; varying float vSeed;
void main() {
  vLocal = position; vSize = iSize; vN = normal; vTint = iTint; vSeed = iSeed;
  vec3 p = position * iSize + iPos;
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const BUILDING_FRAG = /* glsl */ `
uniform vec3 uFog; uniform float uTime;
varying vec3 vLocal; varying vec3 vSize; varying vec3 vN; varying vec3 vWorld; varying vec3 vTint; varying float vSeed;
${FRAG_COMMON}
void main() {
  vec3 n = abs(vN);
  vec3 col = vec3(0.02, 0.016, 0.045);
  if (n.y < 0.5) {
    vec2 uv = n.x > 0.5 ? vec2(vLocal.z * vSize.z, vLocal.y * vSize.y) : vec2(vLocal.x * vSize.x, vLocal.y * vSize.y);
    vec2 cs = vec2(1.7, 2.4);
    vec2 cell = floor(uv / cs);
    vec2 f = fract(uv / cs);
    float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.22, f.y) * step(f.y, 0.78);
    float hh = hash21(cell + vec2(vSeed * 13.7, n.x > 0.5 ? 41.0 : 7.0));
    float lit = step(0.52, hh);
    float flick = step(0.997, hash21(cell + floor(uTime * 3.0)));
    vec3 wc = hh > 0.93 ? vec3(1.0, 0.3, 0.85) : hh > 0.8 ? vec3(0.35, 0.95, 1.0) : vec3(1.0, 0.72, 0.38);
    col += wc * win * lit * (1.0 - flick) * 1.25;
    // vertical neon strips on some towers
    float strip = step(0.72, fract(vSeed * 7.31)) * (1.0 - smoothstep(0.08, 0.22, abs(vLocal.x * vSize.x + vLocal.z * vSize.z)));
    col += vTint * strip * 2.2;
  }
  col += vTint * smoothstep(0.485, 0.5, vLocal.y) * 2.4; // glowing roof edge
  float d = length(vWorld - cameraPosition);
  col = mix(col, uFog, smoothstep(60.0, 520.0, d));
  col = mix(col, uFog * 0.8, smoothstep(-25.0, -85.0, vWorld.y) * 0.85); // street haze
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const HIGHWAY_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vWorld;
void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;

const HIGHWAY_FRAG = /* glsl */ `
uniform float uTime; uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uFog; uniform float uSpeed;
varying vec2 vUv; varying vec3 vWorld;
${FRAG_COMMON}
void main() {
  float lane = vUv.y;
  float along = vUv.x * 160.0;
  float side = step(0.5, lane);
  float t = along + uTime * uSpeed * (side > 0.5 ? 1.0 : -1.3);
  float cars = step(0.82, fract(t * 0.37 + floor(lane * 4.0) * 0.21)) * step(0.15, fract(lane * 4.0)) * step(fract(lane * 4.0), 0.85);
  vec3 col = vec3(0.03, 0.02, 0.06) + mix(uColA, uColB, side) * cars * 3.0;
  col += mix(uColA, uColB, 0.5) * (1.0 - smoothstep(0.0, 0.05, min(lane, 1.0 - lane))) * 2.0;
  float d = length(vWorld - cameraPosition);
  col = mix(col, uFog, smoothstep(80.0, 600.0, d));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RAIN_VERT = /* glsl */ `
attribute vec4 aSeed; attribute float aEnd;
uniform float uTime; uniform vec3 uCenter;
varying float vA;
void main() {
  vec3 p = vec3(aSeed.x * 30.0 - 15.0, 0.0, aSeed.z * 30.0 - 22.0);
  float fall = mod(aSeed.y * 20.0 - uTime * (14.0 + aSeed.w * 6.0), 20.0) - 2.0;
  p.y = fall - aEnd * 0.55;
  p.x += aEnd * 0.08;
  p += uCenter;
  vA = 0.35 + aSeed.w * 0.4;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const RAIN_FRAG = /* glsl */ `
varying float vA;
void main() { gl_FragColor = vec4(vec3(0.55, 0.8, 1.0) * vA, vA); }`;

const BEAM_VERT = /* glsl */ `
varying float vY;
void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity;
varying float vY;
void main() { float a = pow(1.0 - vY, 1.6) * uOpacity; gl_FragColor = vec4(uColor * a, a); }`;

const STEAM_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
${FRAG_COMMON}
void main() {
  vec2 uv = vUv;
  float n = fbm(vec2(uv.x * 3.0, uv.y * 2.0 - uTime * 0.6));
  float a = smoothstep(0.35, 0.8, n) * smoothstep(0.0, 0.25, uv.y) * smoothstep(1.0, 0.5, uv.y) * smoothstep(0.5, 0.15, abs(uv.x - 0.5)) * 0.35;
  gl_FragColor = vec4(vec3(0.75, 0.6, 0.95) * a, a);
}`;

void COMMON;

function makeBillboardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const c = canvas.getContext('2d');
    const g = c.createLinearGradient(0, 0, 1024, 512);
    g.addColorStop(0, '#12002a');
    g.addColorStop(1, '#2a0030');
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 512);
    c.strokeStyle = '#00f5ff';
    c.lineWidth = 10;
    c.strokeRect(14, 14, 996, 484);
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.shadowColor = '#00f5ff';
    c.shadowBlur = 28;
    c.font = '900 150px Orbitron, "Segoe UI", sans-serif';
    c.fillText('LUMEN', 512, 230);
    c.shadowColor = '#ff2bd6';
    c.fillStyle = '#ff9df5';
    c.font = '800 54px Orbitron, "Segoe UI", sans-serif';
    c.fillText('THE DRIFT IS OPEN', 512, 330);
    c.fillStyle = '#9ff7ff';
    c.font = '700 34px Orbitron, "Segoe UI", sans-serif';
    c.fillText('DON’T STOP RUNNING', 512, 410);
    tex.needsUpdate = true;
  };
  draw();
  if (document.fonts && document.fonts.load) document.fonts.load('900 100px Orbitron').then(draw).catch(() => {});
  return tex;
}

function makeSignTexture(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const c = canvas.getContext('2d');
  c.fillStyle = '#080010';
  c.fillRect(0, 0, 256, 1024);
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.shadowColor = color;
  c.shadowBlur = 30;
  c.font = '900 150px Orbitron, "Segoe UI", sans-serif';
  [...text].forEach((ch, i) => c.fillText(ch, 128, 190 + i * 170));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class LobbyScene {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x1a0526, 40, 520);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 2000);
    this.runners = {};
    this.runnerId = null;
    this.boardSkin = null;
    this.beamT = 0;
    this.swoopT = -1;
    this.time = 0;
    this._fogColor = new THREE.Color(0x1a0526);
    this._build();
  }

  _build() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x6a4cff, 0x0a0614, 0.42));
    const moon = new THREE.DirectionalLight(0xb8f6ff, 0.75);
    moon.position.set(-3, 6, -10);
    s.add(moon);
    this.cyanLight = new THREE.PointLight(0x00f5ff, 14, 16, 2);
    this.cyanLight.position.set(-4.2, 2.6, -1.8);
    this.pinkLight = new THREE.PointLight(0xff2bd6, 8, 14, 2);
    this.pinkLight.position.set(5.8, 2.4, -0.5);
    s.add(this.cyanLight, this.pinkLight);
    // Clear white light on the ring so skin tone and outfit colours read true (owner request).
    this.fillLight = new THREE.PointLight(0xffffff, 9, 14, 2);
    this.fillLight.position.set(0.6, 2.2, 4.2);
    s.add(this.fillLight);
    this.ringKey = new THREE.SpotLight(0xfff6ee, 85, 14, 0.42, 0.55, 1.6);
    this.ringKey.position.set(1.3, 6.2, 3.4);
    s.add(this.ringKey);
    s.add(this.ringKey.target);

    // sky
    this.skyMat = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: { uTime: { value: 0 }, uHue: { value: 0 } }, side: THREE.BackSide, depthWrite: false });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), this.skyMat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.sky = sky;
    s.add(sky);

    // city: ~520 instanced towers with lit windows, leaving a canyon for the Drift highway
    const rng = mulberry(1337);
    const towers = [];
    const tints = ['#00f5ff', '#ff2bd6', '#c77dff', '#39ff14', '#ffd166'].map((h) => new THREE.Color(h));
    for (let i = 0; i < 900 && towers.length < 520; i++) {
      const x = (rng() * 2 - 1) * 380;
      const z = -20 - rng() * 640;
      if (Math.abs(x) < 26 && z < -24) continue; // highway canyon
      if (Math.abs(x) < 14 && z > -30) continue; // keep the area behind the roof open
      const w = 8 + rng() * 18;
      const dd = 8 + rng() * 18;
      const top = -30 + rng() * rng() * 110 + (Math.abs(x) > 120 ? 15 : 0);
      const bottom = -110;
      towers.push({ x, z, w, d: dd, top, bottom, tint: tints[Math.floor(rng() * tints.length)], seed: rng() * 100 });
    }
    const base = new THREE.BoxGeometry(1, 1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.attributes.position);
    geo.setAttribute('normal', base.attributes.normal);
    const pos = new Float32Array(towers.length * 3);
    const size = new Float32Array(towers.length * 3);
    const tint = new Float32Array(towers.length * 3);
    const seed = new Float32Array(towers.length);
    towers.forEach((t, i) => {
      const h = t.top - t.bottom;
      pos.set([t.x, t.bottom + h / 2, t.z], i * 3);
      size.set([t.w, h, t.d], i * 3);
      tint.set([t.tint.r, t.tint.g, t.tint.b], i * 3);
      seed[i] = t.seed;
    });
    geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3));
    geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 3));
    geo.setAttribute('iTint', new THREE.InstancedBufferAttribute(tint, 3));
    geo.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 1));
    geo.instanceCount = towers.length;
    this.cityMat = new THREE.ShaderMaterial({ vertexShader: BUILDING_VERT, fragmentShader: BUILDING_FRAG, uniforms: { uFog: { value: this._fogColor }, uTime: { value: 0 } } });
    const city = new THREE.Mesh(geo, this.cityMat);
    city.frustumCulled = false;
    s.add(city);
    this.towers = towers;

    // the Drift highway (straight to the horizon) + two curved flyovers, with streaming lights
    this.highwayMat = new THREE.ShaderMaterial({
      vertexShader: HIGHWAY_VERT,
      fragmentShader: HIGHWAY_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uColA: { value: new THREE.Color('#00f5ff') },
        uColB: { value: new THREE.Color('#ff2bd6') },
        uFog: { value: this._fogColor },
        uSpeed: { value: 9 },
      },
      side: THREE.DoubleSide,
    });
    const roads = [
      [new THREE.Vector3(0, -16, -12), new THREE.Vector3(0, -16, -700)],
      [new THREE.Vector3(-300, -34, -140), new THREE.Vector3(-40, -26, -120), new THREE.Vector3(60, -22, -260), new THREE.Vector3(320, -30, -300)],
      [new THREE.Vector3(260, -44, -60), new THREE.Vector3(80, -40, -90), new THREE.Vector3(-90, -36, -380), new THREE.Vector3(-280, -42, -520)],
    ];
    for (const pts of roads) {
      const curve = pts.length === 2 ? new THREE.LineCurve3(pts[0], pts[1]) : new THREE.CatmullRomCurve3(pts);
      s.add(new THREE.Mesh(ribbonAlong(curve, 9, 160), this.highwayMat));
    }

    // hover-traffic between the towers
    const carGeo = new THREE.CapsuleGeometry(0.35, 1.6, 3, 6);
    carGeo.rotateX(Math.PI / 2);
    this.cars = new THREE.InstancedMesh(carGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 70);
    this.carData = [];
    const carCols = ['#ffffff', '#ff3864', '#9ff7ff', '#ffd166', '#ff2bd6'].map((h) => new THREE.Color(h).multiplyScalar(2.2));
    for (let i = 0; i < 70; i++) {
      const lane = rng() < 0.5 ? -1 : 1;
      this.carData.push({ x: (rng() * 2 - 1) * 200, y: -6 + rng() * 40, z0: rng() * 600, speed: (18 + rng() * 30) * lane, axis: rng() < 0.7 ? 'z' : 'x' });
      this.cars.setColorAt(i, carCols[i % carCols.length]);
    }
    this.cars.frustumCulled = false;
    s.add(this.cars);

    // searchlights sweeping the clouds
    this.beams = [];
    const beamGeo = new THREE.ConeGeometry(9, 260, 24, 1, true);
    beamGeo.translate(0, -130, 0);
    beamGeo.rotateX(Math.PI);
    for (const [x, z, col] of [[-120, -260, '#9ff7ff'], [150, -330, '#ff9df5'], [40, -480, '#c77dff']]) {
      const m = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        uniforms: { uColor: { value: new THREE.Color(col) }, uOpacity: { value: 0.16 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }));
      m.position.set(x, 10, z);
      s.add(m);
      this.beams.push(m);
    }

    // ---------------- the rooftop ----------------
    const roof = new THREE.Group();
    s.add(roof);
    const concrete = new THREE.MeshStandardMaterial({ color: 0x110f19, roughness: 0.62, metalness: 0.28 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.6, 13), concrete);
    floor.position.set(0, -0.3, -2.5);
    roof.add(floor);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(18.4, 40, 13.4), new THREE.MeshStandardMaterial({ color: 0x0c0a14, roughness: 0.8 }));
    wall.position.set(0, -20.6, -2.5);
    roof.add(wall);
    const trimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#00f5ff').multiplyScalar(2.4) });
    for (const [w, d, x, z] of [[18.2, 0.08, 0, 4.0], [18.2, 0.08, 0, -9.0], [0.08, 13.1, -9.05, -2.5], [0.08, 13.1, 9.05, -2.5]]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), trimMat);
      t.position.set(x, 0.02, z);
      roof.add(t);
    }
    // railing on the sides
    const railMat = new THREE.MeshStandardMaterial({ color: 0x2b2840, metalness: 0.8, roughness: 0.3 });
    for (const x of [-8.8, 8.8]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 12.6), railMat);
      rail.position.set(x, 1.05, -2.5);
      roof.add(rail);
      for (let z = 3.6; z > -9; z -= 1.6) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), railMat);
        post.position.set(x, 0.52, z);
        roof.add(post);
      }
    }
    // AC units with spinning fans
    const metal = new THREE.MeshStandardMaterial({ color: 0x5a5678, metalness: 0.55, roughness: 0.4, emissive: 0x0c0a18 });
    this.fans = [];
    for (const [x, z] of [[-5.6, -3.2], [5.4, -4.4], [3.2, -6.8]]) {
      const unit = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.3, 1.6), metal);
      unit.position.set(x, 0.65, z);
      roof.add(unit);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 6), new THREE.MeshStandardMaterial({ color: 0x14121e, metalness: 0.5, roughness: 0.5 }));
      fan.position.set(x, 1.34, z);
      roof.add(fan);
      this.fans.push(fan);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color('#39ff14').multiplyScalar(2) }));
      led.position.set(x, 0.95, z + 0.81);
      roof.add(led);
    }
    // antenna mast with a blinking light
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 9, 8), railMat);
    mast.position.set(7.2, 4.5, -7.6);
    roof.add(mast);
    this.blink = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2b55').multiplyScalar(3) }));
    this.blink.position.set(7.2, 9.1, -7.6);
    roof.add(this.blink);
    // hologram billboard + vertical sign
    this.billboardMat = new THREE.MeshBasicMaterial({ map: makeBillboardTexture(), transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.billboard = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 4.2), this.billboardMat);
    this.billboard.position.set(-7.4, 3.3, -9.2);
    this.billboard.rotation.y = 0.48;
    this.billboard.scale.setScalar(0.78);
    roof.add(this.billboard);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.6, 0.12), railMat);
    frame.position.set(-7.4, 0.9, -9.3);
    roof.add(frame);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 4.4), new THREE.MeshBasicMaterial({ map: makeSignTexture('DRIFT', '#ff2bd6'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sign.position.set(8.95, 3.4, -1.0);
    sign.rotation.y = -Math.PI / 2;
    roof.add(sign);
    // steam vents
    this.steamMat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: STEAM_FRAG,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.steam = [];
    for (const [x, z] of [[-3.2, -7.4], [6.6, -2.2]]) {
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.5, 12), metal);
      vent.position.set(x, 0.25, z);
      roof.add(vent);
      const plume = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.2), this.steamMat);
      plume.position.set(x, 2.4, z);
      roof.add(plume);
      this.steam.push(plume);
    }
    // wet-floor neon reflections
    for (const [x, z, col, r] of [[-3.6, -3.4, '#00f5ff', 1.1], [3.6, -2.6, '#ff2bd6', 0.9], [-0.8, -5.6, '#c77dff', 1.4]]) {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(0.35), transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false }));
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(x, 0.012, z);
      puddle.scale.set(1, 0.6, 1);
      roof.add(puddle);
    }

    // rain
    const N = 900;
    const seeds = new Float32Array(N * 2 * 4);
    const ends = new Float32Array(N * 2);
    const rr = mulberry(77);
    for (let i = 0; i < N; i++) {
      const sd = [rr(), rr(), rr(), rr()];
      seeds.set(sd, i * 8);
      seeds.set(sd, i * 8 + 4);
      ends[i * 2] = 0;
      ends[i * 2 + 1] = 1;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
    this.rainMat = new THREE.ShaderMaterial({
      vertexShader: RAIN_VERT,
      fragmentShader: RAIN_FRAG,
      uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const rain = new THREE.LineSegments(rainGeo, this.rainMat);
    rain.frustumCulled = false;
    s.add(rain);

    // runner spot + spawn beam
    this.runnerSpot = new THREE.Group();
    this.runnerSpot.position.set(0, 0, 0);
    s.add(this.runnerSpot);
    this.spawnBeamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      uniforms: { uColor: { value: new THREE.Color('#9ff7ff') }, uOpacity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const spawnGeo = new THREE.CylinderGeometry(0.9, 0.9, 8, 32, 1, true);
    spawnGeo.translate(0, 4, 0);
    this.spawnBeam = new THREE.Mesh(spawnGeo, this.spawnBeamMat);
    s.add(this.spawnBeam);
    // White pad ring + a pool of clear light, so face, skin tone and outfit colours read true.
    const pad = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.92, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(1.5), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(0.78, 48),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying vec2 vUv; void main(){ float r = length(vUv-0.5)*2.0; gl_FragColor = vec4(vec3(1.0,0.97,0.93) * (0.22 * (1.0 - r*r)), 1.0); }',
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.012;
    s.add(pool);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.015;
    this.pad = pad;
    s.add(pad);
  }

  setRunner(runnerId) {
    if (this.runnerId === runnerId) return;
    this.runnerId = runnerId;
    if (!this.runners[runnerId]) {
      const r = createRunner(runnerId, { lobby: true });
      if (this.idleEmotes) r.setIdleEmotes(this.idleEmotes);
      this.runners[runnerId] = r;
      this.runnerSpot.add(r.group);
      r.ready.catch((err) => console.warn('[photon-drift] lobby runner failed', err));
    }
    for (const [id, r] of Object.entries(this.runners)) r.group.visible = id === runnerId;
    this.beamT = 1; // light-beam "spawn" when switching runners
  }

  setBoard(craftId) {
    if (this.boardSkin === craftId) return;
    if (this.board) this.scene.remove(this.board.group);
    this.board = buildBoard(craftId);
    // the board hovers beside the runner, idling at knee height
    // a real board on show: bigger, turning slowly, tipped so the deck and its graphic read
    this.board.group.position.set(1.7, 0.55, -1.4);
    this.board.group.rotation.set(0, -0.9, 0);
    this.board.group.scale.setScalar(1.45);
    this.board.glowMat.opacity = 0.3;
    this.scene.add(this.board.group);
    this.boardSkin = craftId;
  }

  // ---- photo mode (M8): orbit camera, held poses, sky colour ----
  /** The equipped (or previewed) weapon floats over a small plinth beside the runner (M11). */
  setWeapon(id) {
    if (this.weaponId === id) return;
    this.weaponId = id;
    if (!this.weaponStand) {
      const stand = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.5, 18), new THREE.MeshStandardMaterial({ color: '#1a1c26', metalness: 0.7, roughness: 0.35 }));
      plinth.position.y = 0.25;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a3a').multiplyScalar(2), toneMapped: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.5;
      stand.add(plinth, ring);
      stand.position.set(-1.75, 0, -1.3);
      this.weaponStand = stand;
      this.weaponPivot = new THREE.Group();
      this.weaponPivot.position.y = 1.1;
      stand.add(this.weaponPivot);
      this.scene.add(stand);
    }
    while (this.weaponPivot.children.length) this.weaponPivot.remove(this.weaponPivot.children[0]);
    const model = buildWeapon(id);
    if (model) {
      // centre it over the plinth, tipped a little
      const box = new THREE.Box3().setFromObject(model);
      const c = box.getCenter(new THREE.Vector3());
      model.position.sub(c);
      const holder = new THREE.Group();
      holder.add(model);
      holder.rotation.z = 0.35;
      holder.scale.setScalar(1.25);
      this.weaponPivot.add(holder);
    }
    this.weaponStand.visible = Boolean(model);
    if (this.photoWeaponOn) this._holdWeapon(true);
  }

  _holdWeapon(on) {
    this.photoWeaponOn = on;
    const r = this.runners && this.runners[this.runnerId];
    if (!r || !r.attachToHand) return;
    r.attachToHand(on && this.weaponId && this.weaponId !== 'fists' ? buildWeapon(this.weaponId) : null);
  }

  setPhoto(on) {
    this.photo = on ? { yaw: 0.35, pitch: 0.1, dist: 4.4 } : null;
    const r = this.runners[this.runnerId];
    if (!on && r && r.hold) r.hold(null);
    if (!on) this.skyMat.uniforms.uHue.value = 0;
  }

  photoOrbit(dYaw, dPitch) {
    if (!this.photo) return;
    this.photo.yaw += dYaw;
    this.photo.pitch = Math.max(-0.15, Math.min(0.9, this.photo.pitch + dPitch));
  }

  photoZoom(factor) {
    if (this.photo) this.photo.dist = Math.max(2.0, Math.min(8.5, this.photo.dist * factor));
  }

  photoPose(name) {
    // the WEAPON pose: the runner holds the weapon in a fighting stance
    const weaponPose = name === 'weapon';
    this._holdWeapon(weaponPose);
    if (weaponPose) name = this.weaponId === 'pistol' || this.weaponId === 'cannon' ? 'pistolIdle' : 'swordIdle';
    const r = this.runners[this.runnerId];
    if (r && r.hold) r.hold(name);
  }

  setSkyHue(h) {
    this.skyMat.uniforms.uHue.value = h;
  }

  emote(name) {
    const r = this.runners[this.runnerId];
    if (r && r.emote) r.emote(name);
  }

  /** The emotes the lobby runner picks from when it plays one on its own. */
  setIdleEmotes(ids) {
    this.idleEmotes = ids;
    for (const r of Object.values(this.runners)) if (r.setIdleEmotes) r.setIdleEmotes(ids);
  }

  startSwoop() {
    this.swoopT = 0;
  }

  /** Updates the lobby; returns the flash amount for the post pass. */
  update(engine, dt, width, height, phaseColor) {
    this.time += dt;
    const t = this.time;
    const portrait = height > width * 1.05;
    this.setRunner(engine.runnerId || 'kai');
    this.setBoard(engine.craftId || 'core');

    this.skyMat.uniforms.uTime.value = t;
    this.cityMat.uniforms.uTime.value = t;
    this.highwayMat.uniforms.uTime.value = t;
    this.rainMat.uniforms.uTime.value = t;
    this.steamMat.uniforms.uTime.value = t;
    for (const f of this.fans) f.rotation.y = t * 9;
    this.blink.visible = Math.floor(t * 1.4) % 2 === 0;
    this.billboardMat.opacity = 0.78 + 0.14 * Math.sin(t * 2.3) + (Math.sin(t * 37) > 0.97 ? -0.5 : 0);
    this.beams.forEach((b, i) => {
      b.rotation.z = Math.sin(t * 0.25 + i * 2.1) * 0.5;
      b.rotation.x = -0.25 + Math.cos(t * 0.2 + i) * 0.2;
    });
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    this.carData.forEach((c, i) => {
      const travel = ((c.z0 + t * c.speed) % 600 + 600) % 600;
      if (c.axis === 'z') {
        p.set(c.x, c.y, -20 - travel);
        q.identity();
      } else {
        p.set(-300 + travel, c.y, -60 - (c.z0 % 400));
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
      }
      m.compose(p, q, sc);
      this.cars.setMatrixAt(i, m);
    });
    this.cars.instanceMatrix.needsUpdate = true;

    // runner + spawn beam
    const runner = this.runners[this.runnerId];
    if (runner) {
      runner.group.rotation.y = Math.PI - 0.38;
      runner.rim.color.value.copy(phaseColor).multiplyScalar(0.22); // a hint of neon, not a tint
      runner.update(engine, dt, 0);
    }
    if (this.beamT > 0) this.beamT = Math.max(0, this.beamT - dt * 1.4);
    this.spawnBeamMat.uniforms.uOpacity.value = this.beamT * 0.85;
    this.pad.material.opacity = 0.32 + 0.16 * Math.sin(t * 3);
    if (this.board) {
      this.board.group.position.x = portrait ? 1.15 : 1.7;
      this.board.group.position.y = 0.55 + Math.sin(t * 1.8) * 0.06;
      this.board.group.rotation.y = -0.9 + t * 0.45;
      this.board.group.rotation.x = 0.32 * Math.sin(t * 0.45 + 0.6);
      this.board.group.rotation.z = Math.sin(t * 1.3) * 0.05;
    }

    // camera: slow drift around the runner, or the dive off the roof
    const cam = this.camera;
    cam.aspect = width / height;
    let flash = 0;
    if (this.swoopT >= 0) {
      this.swoopT += dt;
      const k = Math.min(1, this.swoopT / 0.62);
      const e = k * k * (3 - 2 * k);
      cam.position.set(0, 1.6 + e * 2.5 - e * e * 18, 5.2 - e * 26);
      cam.lookAt(0, -14 * e, -40 - e * 60);
      cam.fov = 48 + e * 34;
      flash = Math.max(0, (k - 0.55) / 0.45);
    } else if (this.photo) {
      const p = this.photo;
      const r = p.dist * Math.cos(p.pitch);
      cam.position.set(Math.sin(p.yaw) * r, 0.85 + Math.sin(p.pitch) * p.dist, Math.cos(p.yaw) * r);
      cam.lookAt(0, 0.85, 0);
      cam.fov = 42;
    } else {
      const sway = Math.sin(t * 0.13) * 0.32;
      const dist = portrait ? 5.6 : 5.0;
      cam.position.set(Math.sin(sway) * dist, (portrait ? 1.5 : 1.35) + Math.sin(t * 0.21) * 0.08, Math.cos(sway) * dist - 0.4);
      cam.lookAt(0, portrait ? 0.62 : 0.95, -0.6);
      cam.fov = portrait ? 56 : 44;
      if (!portrait) cam.position.x += 0.9; // runner sits a little left of centre on wide screens
    }
    cam.updateProjectionMatrix();
    this.sky.position.copy(cam.position);
    this.rainMat.uniforms.uCenter.value.set(cam.position.x, 0, cam.position.z);
    return flash;
  }

  get swooping() {
    return this.swoopT >= 0 && this.swoopT < 0.62;
  }

  resetSwoop() {
    this.swoopT = -1;
  }
}

function ribbonAlong(curve, width, segments) {
  const pts = curve.getSpacedPoints(segments);
  const positions = [];
  const uvs = [];
  const index = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const tangent = new THREE.Vector3().subVectors(b, a).normalize();
    const side = new THREE.Vector3().crossVectors(tangent, up).normalize().multiplyScalar(width / 2);
    const l = pts[i].clone().sub(side);
    const r = pts[i].clone().add(side);
    positions.push(l.x, l.y, l.z, r.x, r.y, r.z);
    uvs.push(i / (pts.length - 1), 0, i / (pts.length - 1), 1);
    if (i < pts.length - 1) {
      const k = i * 2;
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
