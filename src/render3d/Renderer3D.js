import * as THREE from 'three';
import { BIOMES, REAL_WORLD_BY_ID, REAL_WORLDS, LANE_WIDTH, PHYSICS, POWERUP_SPECS, QUALITY_PRESETS, TRACK_HALF_WIDTH, beatSecondsAtDistance, getBiomeStateForDistance, getNextSectorGate, getVertigoState } from '../config.js';
import { BEND, bendMaterial } from './bend.js';
import { raceGhostState } from '../online.js';
import {
  BOX_FRAG,
  BEND_GLSL,
  BOX_VERT,
  DECAL_FRAG,
  DECAL_VERT,
  GATE_FRAG,
  POINTS_FRAG,
  POINTS_VERT,
  SKY_FRAG,
  SKY_VERT,
  TERRAIN_FRAG,
  TERRAIN_VERT,
  TRACK_FRAG,
  TRACK_VERT,
  TRAIL_FRAG,
  TRAIL_VERT,
  WEATHER_FRAG,
  WEATHER_VERT,
  COIN_FRAG,
  COIN_VERT,
} from './shaders.js';
import { PostPipeline } from './post.js';
import { buildCraft, buildDrone, buildHand, buildPowerup, fresnelMaterial, hdr } from './models.js';
import { HAND_GRIP, buildBoard, createRunner } from './runner.js';
import { LobbyScene } from './lobby.js';
import { DressingRoomScene } from './dressingroom.js';
import { HellScene, buildWeapon } from './underworld3d.js';
import { SnowSpray } from './world3d.js';
import { buildRealWorld } from './worlds.js';
import { WORLD_GEAR } from './boards.js';

// real worlds: which look the sky, road and terrain shaders draw
const WORLD_KIND = { snow: 0, volcano: 1, autumn: 2, city: 3, desert: 4, moon: 5, ocean: 6 };

/**
 * Obstacle skins per real world: same hitboxes, real materials. Box patterns (shaders.js):
 * 11 ice, 12 timber, 13 painted vehicle, 14 basalt + lava seams, 15 concrete, 16 sandstone,
 * 17 metal panel, 18 hay, 19 banded paint. Pits: 8 crevasse, 9 lava, 10 plain pit, 11 whirlpool.
 * cap = snow lying on top.
 */
const WORLD_SKINS = {
  snow: { cap: 1, pillar: [11, '#bfe6ff'], barrier: [12, '#6b4428'], beam: [11, '#bfe6ff'], post: [12, '#6b4428'], train: ['#c0392b', '#e0661c'], pit: [8, '#bfe6ff'] },
  volcano: { cap: 0, pillar: [14, '#ff5a1f'], barrier: [14, '#ff7a2a'], beam: [14, '#ff5a1f'], post: [14, '#ff5a1f'], train: ['#3a3f46', '#5a3a2a'], pit: [9, '#ff5a1f'] },
  autumn: { cap: 0, pillar: [18, '#d9a441'], barrier: [12, '#7a4a2a'], beam: [12, '#8a5a34'], post: [12, '#6a4428'], train: ['#2f7d3a', '#b03a2e'], pit: [10, '#6a4424'] },
  city: { cap: 0, pillar: [15, '#ffd400'], barrier: [19, '#e8382e'], beam: [19, '#e8382e'], post: [15, '#ffd400'], train: ['#f2c200', '#2a6fd6'], pit: [10, '#8a8f96'] },
  desert: { cap: 0, pillar: [16, '#d58a4a'], barrier: [12, '#9a6a3c'], beam: [16, '#c87a40'], post: [12, '#8a5a30'], train: ['#c0392b', '#e0a030'], pit: [10, '#d9a066'] },
  moon: { cap: 0, pillar: [17, '#c9ccd2'], barrier: [17, '#e0a01c'], beam: [17, '#d8dade'], post: [17, '#9a9ea6'], train: ['#e8e8ea', '#d8dade'], pit: [10, '#9a9ca2'] },
  ocean: { cap: 0, pillar: [19, '#e8382e'], barrier: [12, '#7a5230'], beam: [12, '#7a5a3a'], post: [12, '#5a4028'], train: ['#f4f4f0', '#1f6fb2'], pit: [11, '#1f6fb2'] },
};

const MAX_BOXES = 320;
const MAX_GATES = 48;
const MAX_DECALS = 64;
const MAX_RAMPS = 8;
const SWING_PIVOT_Y = 7.4;
const MAX_SHARDS = 140;
const COIN_RADIUS = 0.27;
const MAX_POINTS = 256;
const TRAIL_N = 48;
const RING_POOL = 14;
const WEATHER_MAX = 720;
const TERRAIN_INNER = TRACK_HALF_WIDTH + 1.8;

const TERRAIN_KIND = {
  neon: 0, snow: 1, desert: 2, ocean: 3, lava: 4, jungle: 5, prism: 6, void: 7,
  market: 8, sakura: 9, canyon: 10, storm: 11, mirror: 12, inverted: 13, kaleido: 14, glitch: 15,
};
const WEATHER_KIND = { none: 0, snow: 1, sand: 2, spray: 3, embers: 4, spores: 5, sparks: 6, warp: 7, rain: 8, petals: 9, dust: 10, glitch: 11, leaves: 9 };
const WEATHER_COLOR = {
  snow: '#e6fcff',
  sand: '#ffd166',
  spray: '#9ff7ff',
  embers: '#ff6d00',
  spores: '#39ff14',
  sparks: '#ff9df5',
  warp: '#e6ffff',
  rain: '#9ec5ff',
  petals: '#ffb3d9',
  leaves: '#ff8a2a',
  dust: '#ffb36b',
  glitch: '#39ff14',
  none: '#ffffff',
};
const BIOME_KEYS = [
  'skyTop', 'skyMid', 'skyHorizon', 'sunTop', 'sunBottom', 'deckNear', 'deckFar', 'gridColor',
  'railColor', 'cityGlow', 'terrainFill', 'terrainStroke', 'archColor', 'fogColor',
];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smooth(dt, rate) {
  return 1 - Math.exp(-rate * dt);
}

/** Instanced attribute writer for neon boxes, gates and floor decals. */
class InstanceWriter {
  constructor(geometry, layout, max) {
    this.geometry = geometry;
    this.layout = layout;
    this.max = max;
    this.n = 0;
    this.attrs = {};
    for (const [name, size] of Object.entries(layout)) {
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
      attr.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, attr);
      this.attrs[name] = attr;
    }
  }
  reset() {
    this.n = 0;
  }
  /** values: { name: number[] | Color } in layout order. Returns false when full. */
  push(values) {
    if (this.n >= this.max) return false;
    for (const [name, size] of Object.entries(this.layout)) {
      const arr = this.attrs[name].array;
      const v = values[name];
      const o = this.n * size;
      if (size === 1) arr[o] = v;
      else if (v.isColor) {
        arr[o] = v.r;
        arr[o + 1] = v.g;
        arr[o + 2] = v.b;
      } else {
        for (let i = 0; i < size; i++) arr[o + i] = v[i];
      }
    }
    this.n++;
    return true;
  }
  commit() {
    this.geometry.instanceCount = this.n;
    for (const attr of Object.values(this.attrs)) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.n * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}

function instancedFrom(baseGeometry) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseGeometry.index;
  for (const name of Object.keys(baseGeometry.attributes)) geo.setAttribute(name, baseGeometry.attributes[name]);
  geo.instanceCount = 0;
  return geo;
}

/**
 * Renderer 2.0 (GAME-DESIGN §6–10, README Lane B): real 3D on WebGL2 via three.js,
 * everything modelled in code. Same interface as the Lite Canvas renderer:
 * setQuality, setReducedMotion, resize, render(engine, frameDt).
 */
export class Renderer3D {
  static isSupported() {
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2'));
    } catch {
      return false;
    }
  }

  constructor(canvas) {
    this.canvas = canvas;
    this.kind = '3d';
    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.reducedMotion = false;
    this.quality = QUALITY_PRESETS.auto;
    this.renderScale = this.quality.scale || 0.85;
    this.lost = false;
    this._time = 0;
    this._camX = 0;
    this._camY = 3.5;
    this._camRoll = 0;
    this._fov = 1;
    this._dyn = { acc: 0, frames: 0, samples: [], goodWindows: 0 };
    this._colorCache = new Map();
    this._tmpColor = new THREE.Color();

    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.05;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.setClearColor(0x050312, 1);

    this._onLost = (e) => {
      e.preventDefault();
      this.lost = true;
    };
    this._onRestored = () => {
      this.lost = false;
      this.post.setSize(this.post.width, this.post.height, true);
    };
    canvas.addEventListener('webglcontextlost', this._onLost, false);
    canvas.addEventListener('webglcontextrestored', this._onRestored, false);

    this.post = new PostPipeline(this.gl);
    this._buildScene();
    this._buildPopupLayer();
  }

  // ------------------------------------------------------------------ setup

  _buildScene() {
    const scene = (this.scene = new THREE.Scene());
    scene.fog = new THREE.Fog(0x1f0836, 150, 300);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1400);

    this.hemi = new THREE.HemisphereLight(0x7f5cff, 0x080410, 1.1);
    this.sun = new THREE.DirectionalLight(0xffc08a, 1.6);
    this.sun.position.set(0.4, 0.9, -1);
    scene.add(this.hemi, this.sun);
    // Neutral key from behind the camera so the runner's outfit and skin read in the run.
    this.runnerKey = new THREE.DirectionalLight(0xffffff, 5.5);
    this.runnerKey.position.set(0.9, 3.2, -4.5);
    scene.add(this.runnerKey);

    // Blended sector colours (linear), updated every frame.
    this.col = Object.fromEntries(BIOME_KEYS.map((k) => [k, new THREE.Color()]));
    this.flashColor = new THREE.Color(1, 1, 1);

    // Sky dome
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uTop: { value: this.col.skyTop },
        uMid: { value: this.col.skyMid },
        uHorizon: { value: this.col.skyHorizon },
        uFog: { value: this.col.fogColor },
        uSunTop: { value: this.col.sunTop },
        uSunBottom: { value: this.col.sunBottom },
        uCity: { value: this.col.cityGlow },
        uSil: { value: new THREE.Color() },
        uTime: { value: 0 },
        uSilA: { value: 0 },
        uSilB: { value: 0 },
        uBlend: { value: 0 },
        uStars: { value: 1 },
        uReal: { value: 0 },
        uWorldKind: { value: 0 },
        uSkyStream: { value: 0 },
        uBlackout: { value: 0 },
        uInvert: { value: 0 },
        uMirrorSky: { value: 0 },
        uFlash: { value: 0 },
        uBoltAz: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    scene.add(this.sky);

    // Track deck
    const trackLen = 380;
    const trackGeo = new THREE.PlaneGeometry((TRACK_HALF_WIDTH + 0.7) * 2, trackLen, 1, 1);
    trackGeo.rotateX(-Math.PI / 2);
    trackGeo.translate(0, 0, -(trackLen / 2 - 16));
    this.trackMat = new THREE.ShaderMaterial({
      vertexShader: TRACK_VERT,
      fragmentShader: TRACK_FRAG,
      uniforms: {
        uDeckNear: { value: this.col.deckNear },
        uDeckFar: { value: this.col.deckFar },
        uGrid: { value: this.col.gridColor },
        uRail: { value: this.col.railColor },
        uFog: { value: this.col.fogColor },
        uSheen: { value: this.col.sunBottom },
        uScroll: { value: 0 },
        uFar: { value: 300 },
        uTime: { value: 0 },
        uHalfWidth: { value: TRACK_HALF_WIDTH },
        uLaneWidth: { value: LANE_WIDTH },
        uRailPulse: { value: 0 },
        uWorldA: { value: 1e5 },
        uWorldB: { value: 1e5 },
        uWorldKind: { value: 0 },
        uBlackout: { value: 0 },
        uBend: BEND,
      },
    });
    this.track = new THREE.Mesh(trackGeo, this.trackMat);
    this.track.renderOrder = 0;
    this.track.frustumCulled = false;
    scene.add(this.track);

    // Side terrain (synthwave ridges), one shader, two meshes
    this.terrainMat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERT,
      fragmentShader: TERRAIN_FRAG,
      uniforms: {
        uScroll: { value: 0 },
        uTime: { value: 0 },
        uSide: { value: 1 },
        uKindA: { value: 0 },
        uKindB: { value: 0 },
        uBlend: { value: 0 },
        uInner: { value: TERRAIN_INNER },
        uFlat: { value: 0 },
        uReal: { value: 0 },
        uWorldKind: { value: 0 },
        uFill: { value: this.col.terrainFill },
        uStroke: { value: this.col.terrainStroke },
        uFog: { value: this.col.fogColor },
        uCap: { value: new THREE.Color('#e6fcff') },
        uGlow: { value: new THREE.Color('#ff5400') },
        uFar: { value: 300 },
        uCapH: { value: 0 },
        uValleyGlow: { value: 0 },
        uBlackout: { value: 0 },
        uBend: BEND,
      },
    });
    this.terrain = [];
    for (const side of [-1, 1]) {
      const g = new THREE.PlaneGeometry(56, trackLen, 28, 96);
      g.rotateX(-Math.PI / 2);
      g.translate(side * (TERRAIN_INNER + 28), 0, -(trackLen / 2 - 16));
      const m = new THREE.Mesh(g, this.terrainMat);
      m.renderOrder = -5;
      m.frustumCulled = false;
      scene.add(m);
      this.terrain.push(m);
    }

    // Arches + roadside pylons
    const archPts = [
      [-4.95, 0], [-4.95, 4.6], [-2.57, 6.1], [2.57, 6.1], [4.95, 4.6], [4.95, 0],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0));
    const archPath = new THREE.CurvePath();
    for (let i = 0; i < archPts.length - 1; i++) archPath.add(new THREE.LineCurve3(archPts[i], archPts[i + 1]));
    this.archMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(), fog: true });
    this.arches = new THREE.InstancedMesh(new THREE.TubeGeometry(archPath, 60, 0.075, 6, false), this.archMat, 12);
    this.arches.frustumCulled = false;
    scene.add(this.arches);
    this.pylonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(), fog: true });
    this.pylons = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 3.4, 0.09), this.pylonMat, 40);
    this.pylons.frustumCulled = false;
    scene.add(this.pylons);

    // Obstacles: opaque neon boxes, their wet-floor mirror, glass gates, floor decals
    const boxUniforms = () => ({
      uFog: { value: this.col.fogColor },
      uFar: { value: 300 },
      uMirror: { value: 0 },
      uTime: { value: 0 },
      uHalfWidth: { value: TRACK_HALF_WIDTH },
      uBlackout: { value: 0 },
      uBeatGlow: { value: 1 },
      uBend: BEND,
    });
    const boxGeo = instancedFrom(new THREE.BoxGeometry(1, 1, 1));
    this.boxWriter = new InstanceWriter(boxGeo, { iPos: 3, iSize: 3, iFill: 3, iEdge: 3, iData: 3 }, MAX_BOXES);
    this.boxMat = new THREE.ShaderMaterial({ vertexShader: BOX_VERT, fragmentShader: BOX_FRAG, uniforms: boxUniforms() });
    this.boxes = new THREE.Mesh(boxGeo, this.boxMat);
    this.boxes.frustumCulled = false;
    this.boxes.renderOrder = 2;
    scene.add(this.boxes);

    this.mirrorMat = new THREE.ShaderMaterial({
      vertexShader: BOX_VERT,
      fragmentShader: BOX_FRAG,
      uniforms: { ...boxUniforms(), uMirror: { value: 1 } },
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.mirror = new THREE.Mesh(boxGeo, this.mirrorMat);
    this.mirror.frustumCulled = false;
    this.mirror.renderOrder = 1;
    scene.add(this.mirror);

    const gateGeo = instancedFrom(new THREE.BoxGeometry(1, 1, 1));
    this.gateWriter = new InstanceWriter(gateGeo, { iPos: 3, iSize: 3, iFill: 3, iEdge: 3, iData: 3 }, MAX_GATES);
    this.gateMat = new THREE.ShaderMaterial({
      vertexShader: BOX_VERT,
      fragmentShader: GATE_FRAG,
      uniforms: boxUniforms(),
      transparent: true,
      depthWrite: false,
    });
    this.gates = new THREE.Mesh(gateGeo, this.gateMat);
    this.gates.frustumCulled = false;
    scene.add(this.gates);

    const decalBase = new THREE.PlaneGeometry(1, 1);
    const decalGeo = instancedFrom(decalBase);
    this.decalWriter = new InstanceWriter(decalGeo, { iPos: 3, iSize: 3, iColor: 3, iKind: 1 }, MAX_DECALS);
    this.decalMat = new THREE.ShaderMaterial({
      vertexShader: DECAL_VERT,
      fragmentShader: DECAL_FRAG,
      uniforms: { uFog: { value: this.col.fogColor }, uFar: { value: 300 }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.decals = new THREE.Mesh(decalGeo, this.decalMat);
    this.decals.frustumCulled = false;
    this.decals.renderOrder = 1;
    scene.add(this.decals);

    // Collectibles
    // LUMENS (M9): minted gold coins (the old prism shards, same item underneath)
    this.shardMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uRadius: { value: COIN_RADIUS }, uGlow: { value: new THREE.Color('#fff2c4') }, uBend: BEND },
      vertexShader: COIN_VERT,
      fragmentShader: COIN_FRAG,
    });
    const coinGeo = new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, 0.055, 30, 1);
    coinGeo.rotateX(Math.PI / 2); // faces the runner at rest
    this.shards = new THREE.InstancedMesh(coinGeo, this.shardMat, MAX_SHARDS);
    this.shards.frustumCulled = false;
    scene.add(this.shards);
    // Hell power-up crystals (M10): rare red crystals, only used in the Underdrift
    this.crystalMat = fresnelMaterial({ core: '#4a0010', rim: '#ff2b4a', power: 1.1, rimBoost: 3.4 });
    this.crystals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.36, 0), this.crystalMat, 8);
    this.crystals.frustumCulled = false;
    this.crystals.count = 0;
    scene.add(this.crystals);
    // Weekly event memory chips (M8): gold hexagons
    this.tokenMat = fresnelMaterial({ core: '#2a0a40', rim: '#c77dff', power: 1.2, rimBoost: 3.2 }); // violet so they never read as Lumens
    const tokenGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.09, 6);
    tokenGeo.rotateX(Math.PI / 2);
    this.tokens = new THREE.InstancedMesh(tokenGeo, this.tokenMat, 24);
    this.tokens.frustumCulled = false;
    this.tokens.count = 0;
    scene.add(this.tokens);
    this.powerups = new Map();
    this.drones = [];
    this.swings = [];
    this.moveHands = [];

    // Ramps (M5): a wedge drawn with the box shader (arrows climb the slope).
    const wedge = new THREE.BoxGeometry(1, 1, 1);
    const wp = wedge.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      // local z = +0.5 is the end nearest the runner: drop its top edge to the floor
      if (wp.getY(i) > 0.4 && wp.getZ(i) > 0.4) wp.setY(i, -0.5);
    }
    wedge.computeVertexNormals();
    const rampGeo = instancedFrom(wedge);
    this.rampWriter = new InstanceWriter(rampGeo, { iPos: 3, iSize: 3, iFill: 3, iEdge: 3, iData: 3 }, MAX_RAMPS);
    this.rampMat = new THREE.ShaderMaterial({ vertexShader: BOX_VERT, fragmentShader: BOX_FRAG, uniforms: { ...boxUniforms() } });
    this.ramps = new THREE.Mesh(rampGeo, this.rampMat);
    this.ramps.frustumCulled = false;
    this.ramps.renderOrder = 2;
    scene.add(this.ramps);
    this.hands = [];

    // Human runners (M3) load lazily; the craft is the fallback until they're ready.
    this.runnerHolder = new THREE.Group();
    scene.add(this.runnerHolder);
    this.runners = {};
    this.board = null;
    this.boardSkin = null;

    // Player craft + extras
    this.player = new THREE.Group();
    scene.add(this.player);
    this.crafts = {};
    this.craftId = null;
    this.shieldMat = fresnelMaterial({ core: '#000000', rim: '#39ff14', power: 2.2, rimBoost: 2.2, opacity: 0.85, transparent: true, additive: true });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.05, 32, 20), this.shieldMat);
    this.auraMat = fresnelMaterial({ core: '#000000', rim: '#c77dff', power: 1.8, rimBoost: 2.4, opacity: 0.9, transparent: true, additive: true });
    this.aura = new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 18), this.auraMat);
    this.magnetMat = new THREE.MeshBasicMaterial({ color: hdr('#ffe066', 2), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
    this.magnet = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.03, 6, 64), this.magnetMat);
    this.magnet.rotation.x = Math.PI / 2;
    this.player.add(this.shield, this.aura, this.magnet);

    this.shadowMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color() }, uOpacity: { value: 0.5 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; void main(){ float r = length(vUv-0.5)*2.0; float a = smoothstep(1.0,0.0,r)*uOpacity; gl_FragColor = vec4(uColor*a, a); }',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.shadowMat);
    this.shadow.rotation.x = -Math.PI / 2;
    scene.add(this.shadow);

    // Trail ribbon (two meshes for the twin style)
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    trailGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const tArr = new Float32Array(TRAIL_N * 2);
    const sArr = new Float32Array(TRAIL_N * 2);
    for (let i = 0; i < TRAIL_N; i++) {
      const t = 1 - i / (TRAIL_N - 1);
      tArr[i * 2] = t;
      tArr[i * 2 + 1] = t;
      sArr[i * 2] = -1;
      sArr[i * 2 + 1] = 1;
    }
    trailGeo.setAttribute('aT', new THREE.BufferAttribute(tArr, 1));
    trailGeo.setAttribute('aSide', new THREE.BufferAttribute(sArr, 1));
    const idx = [];
    for (let i = 0; i < TRAIL_N - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    trailGeo.setIndex(idx);
    this.trailGeo = trailGeo;
    this.trailMat = new THREE.ShaderMaterial({
      vertexShader: TRAIL_VERT,
      fragmentShader: TRAIL_FRAG,
      uniforms: { uStyle: { value: 0 }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.trailA = new THREE.Mesh(trailGeo, this.trailMat);
    this.trailB = new THREE.Mesh(trailGeo, this.trailMat);
    this.trailA.frustumCulled = false;
    this.trailB.frustumCulled = false;
    scene.add(this.trailA, this.trailB);

    // Particles (sparks) and shockwave rings
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    pGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(MAX_POINTS), 1).setUsage(THREE.DynamicDrawUsage));
    pGeo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(MAX_POINTS), 1).setUsage(THREE.DynamicDrawUsage));
    this.pointsGeo = pGeo;
    this.pointsMat = new THREE.ShaderMaterial({
      vertexShader: POINTS_VERT,
      fragmentShader: POINTS_FRAG,
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(pGeo, this.pointsMat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.9, 1.0, 48);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < RING_POOL; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false;
      scene.add(m);
      this.rings.push(m);
    }

    // Weather particles
    const seeds = new Float32Array(WEATHER_MAX * 4);
    for (let i = 0; i < WEATHER_MAX; i++) {
      seeds[i * 4] = (Math.random() - 0.5) * 40;
      seeds[i * 4 + 1] = Math.random() * 16;
      seeds[i * 4 + 2] = Math.random() * 90;
      seeds[i * 4 + 3] = Math.random();
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WEATHER_MAX * 3), 3));
    wGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    this.weatherGeo = wGeo;
    this.weatherMat = new THREE.ShaderMaterial({
      vertexShader: WEATHER_VERT,
      fragmentShader: WEATHER_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uKind: { value: 0 },
        uScale: { value: 600 },
        uSpeed: { value: 40 },
        uCam: { value: new THREE.Vector3() },
        uColor: { value: new THREE.Color() },
        uOpacity: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.weather = new THREE.Points(wGeo, this.weatherMat);
    this.weather.frustumCulled = false;
    scene.add(this.weather);
  }

  _buildPopupLayer() {
    const layer = document.createElement('div');
    layer.className = 'popup3d-layer';
    layer.setAttribute('aria-hidden', 'true');
    (this.canvas.parentElement || document.body).appendChild(layer);
    this.popupLayer = layer;
    this.popupEls = [];
    for (let i = 0; i < 8; i++) {
      const el = document.createElement('div');
      el.className = 'popup3d';
      el.style.opacity = '0';
      layer.appendChild(el);
      this.popupEls.push({ el, text: '', color: '' });
    }
  }

  // ------------------------------------------------------------------ settings

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
  }

  /** Settings: Vertigo FX full / reduced / off (GAME-DESIGN §7). */
  setVertigoFx(mode) {
    this.vertigoFx = mode === 'off' || mode === 'reduced' ? mode : 'full';
  }

  /**
   * Compile every run-scene shader in the background while you sit in the lobby, including
   * one of each lazily built model, so TAP TO RUN (and the first train, hand or gate) never
   * hitches on a shader compile.
   */
  _prewarm(engine) {
    this._warmed = true;
    try {
      const shown = [];
      const show = (g) => {
        g.visible = true;
        shown.push(g);
      };
      if (!this.drones.length) {
        const d = buildDrone();
        this.drones.push(d);
        this.scene.add(d.group);
      }
      if (!this.swings.length) {
        const s = this._buildSwing();
        this.swings.push(s);
        this.scene.add(s.group);
      }
      if (!this.moveHands.length) {
        const h = buildHand();
        h.material.uniforms.uRim.value.set('#ead1ff');
        h.material.uniforms.uRimBoost.value = 4.2;
        h.material.uniforms.uCore.value.set('#5b2391');
        h.material.uniforms.uPower.value = 1.15;
        this.moveHands.push(h);
        this.scene.add(h.group);
      }
      if (!this.hands.length) {
        const h = buildHand();
        this.hands.push(h);
        this.scene.add(h.group);
      }
      this._syncMemoryGate({ state: 'title' }, 0, 300, 0); // builds the gate (kept hidden)
      // one model per power-up kind
      for (const [kind, spec] of Object.entries(POWERUP_SPECS)) {
        let list = this.powerups.get(kind);
        if (!list) {
          list = [];
          this.powerups.set(kind, list);
        }
        if (!list.length) {
          const m = buildPowerup(kind, spec.color);
          list.push(m);
          this.scene.add(m.group);
        }
        show(list[0].group);
      }
      show(this.drones[0].group);
      show(this.swings[0].group);
      show(this.moveHands[0].group);
      show(this.hands[0].group);
      show(this.memoryGate.group);
      // real worlds (M9): the Snow World scenery, the snowboard and the powder spray compile here,
      // so running into the world later never stalls the frame
      if (!this.spray) this.spray = new SnowSpray(this.scene);
      for (const w of REAL_WORLDS) {
        const sc = this._realWorld(w.id);
        show(sc.group);
        for (const pool of sc.pools) pool.mesh.count = 1;
        show(this._worldBoard(w.gear).group);
      }
      show(this.spray.points);
      this._bendAll();
      const hide = () => {
        for (const g of shown) g.visible = false;
      };
      const done = () => {
        hide();
        this._runWarmDone = true;
      };
      this._compileRunScene().then(done, done);
    } catch (err) {
      console.warn('[photon-drift] shader prewarm skipped', err);
    }
  }

  /**
   * The run's own runner (lit by the run scene's lights, so a different shader program from
   * the lobby's) is built and compiled in the lobby too: no freeze a few seconds into a run.
   */
  _prewarmRunner(engine) {
    const runnerId = engine.runnerId || 'kai';
    this._warmedRunners = this._warmedRunners || new Set();
    if (this._warmedRunners.has(runnerId)) return;
    this._warmedRunners.add(runnerId);
    let runner = this.runners[runnerId];
    if (!runner) {
      runner = createRunner(runnerId);
      this.runners[runnerId] = runner;
      this.runnerHolder.add(runner.group);
    }
    // the ghost-racing runner uses a see-through variant: compile it here too
    if (!this.ghostRunner || this.ghostRunnerId !== runnerId) {
      if (this.ghostRunner) {
        this.scene.remove(this.ghostRunner.group);
        this.ghostRunner.dispose();
      }
      this.ghostRunner = createRunner(runnerId, { ghost: true });
      this.ghostRunnerId = runnerId;
      this.ghostRunner.group.visible = false;
      this.scene.add(this.ghostRunner.group);
    }
    const ghost = this.ghostRunner;
    Promise.all([runner.ready, ghost.ready])
      .then(() => {
        if (engine.state !== 'title') return;
        ghost.group.visible = true;
        const wasHolder = this.runnerHolder.visible;
        const wasGroup = runner.group.visible;
        this.runnerHolder.visible = true;
        runner.group.visible = true;
        const restore = () => {
          ghost.group.visible = false;
          if (engine.state === 'title') {
            this.runnerHolder.visible = wasHolder;
            runner.group.visible = wasGroup;
          }
        };
        this._compileRunScene().then(restore, restore);
      })
      .catch(() => {});
  }

  /**
   * Compile the run scene's shaders for the HDR target the post pipeline draws into (three.js
   * builds different variants for a render target than for the canvas).
   */
  _compileRunScene() {
    const prev = this.gl.getRenderTarget();
    try {
      if (this.post && this.post.sceneRT) this.gl.setRenderTarget(this.post.sceneRT);
      if (this.gl.compileAsync) return this.gl.compileAsync(this.scene, this.camera);
      this.gl.compile(this.scene, this.camera);
      return Promise.resolve();
    } finally {
      this.gl.setRenderTarget(prev);
    }
  }

  /** Every run-scene material follows the world bend; new models are picked up as they appear. */
  _bendAll() {
    for (const m of [this.trackMat, this.terrainMat, this.boxMat, this.mirrorMat, this.gateMat, this.decalMat, this.rampMat, this.pointsMat, this.weatherMat]) {
      if (m && m.uniforms && !m.uniforms.uBend) {
        m.uniforms.uBend = BEND;
        m.needsUpdate = true;
      }
    }
    this.scene.traverse((o) => {
      if (!o.material || o === this.sky) return;
      if (o.parent === this.runnerHolder || this._isRunnerPart(o)) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of list) bendMaterial(mat, BEND_GLSL);
    });
  }

  _isRunnerPart(o) {
    for (let p = o; p; p = p.parent) if (p === this.runnerHolder) return true;
    return false;
  }

  /**
   * Vertigo driver: the deterministic schedule (config) scaled by the setting. Off = nothing;
   * Reduced = half strength, no barrel rolls past 60°, no kaleido or blackout.
   */
  _updateVertigo(engine, dt, time) {
    const v = this._vtx || (this._vtx = {});
    const s = this._vs || (this._vs = { curve: 0, hill: 0, crest: 0, twist: 0, storm: 0, inverted: 0, blackout: 0, mirror: 0, kaleido: 0, glitch: 0, rail: 0, breath: 0, stream: 0 });
    const mode = this.reducedMotion && this.vertigoFx !== 'off' ? 'reduced' : this.vertigoFx || 'full';
    const live = engine.state === 'playing' || engine.state === 'paused';
    if (mode === 'off' || !live) {
      for (const k of Object.keys(s)) s[k] += (0 - s[k]) * Math.min(1, dt * 3);
    } else {
      getVertigoState(engine.distance, v);
      const r = mode === 'reduced';
      const target = {
        curve: v.curve * (r ? 0.5 : 1),
        hill: v.hill * (r ? 0.5 : 1),
        crest: v.crest * (r ? 0.5 : 1),
        twist: v.twist * (r ? 0.33 : 1),
        storm: v.storm,
        inverted: v.inverted * (r ? 0.6 : 1),
        blackout: r ? 0 : v.blackout,
        mirror: v.mirror,
        kaleido: r ? 0 : v.kaleido,
        glitch: r ? 0 : v.glitch,
        rail: v.railPulse,
        breath: r ? 0 : v.breath,
        stream: v.skyStream,
      };
      if (this.vertigoOverride) Object.assign(target, this.vertigoOverride); // ?debug=1 screenshots
      const k = this.vertigoOverride ? 1 : Math.min(1, dt * 2.5);
      for (const key of Object.keys(s)) s[key] += (target[key] - s[key]) * k;
    }
    // twist reaches 180° about 240 m ahead at full strength
    BEND.value.set(s.curve, s.hill, s.twist * (Math.PI / 240), s.crest);
    const beat = beatSecondsAtDistance(engine.distance);
    // blackout: obstacle edges glow on the beat (about 2 pulses a second, never below 35%)
    const beatPhase = this.musicBeat ? this.musicBeat.phase : (time / beat) % 1;
    const beatGlow = 0.35 + 0.65 * Math.exp(-beatPhase * 5);
    for (const m of [this.boxMat, this.mirrorMat, this.rampMat]) {
      m.uniforms.uBlackout = m.uniforms.uBlackout || { value: 0 };
      m.uniforms.uBeatGlow = m.uniforms.uBeatGlow || { value: 1 };
      m.uniforms.uBlackout.value = s.blackout;
      m.uniforms.uBeatGlow.value = beatGlow;
    }
    this.trackMat.uniforms.uRailPulse.value = s.rail;
    this.trackMat.uniforms.uBlackout.value = s.blackout;
    this.terrainMat.uniforms.uBlackout.value = s.blackout;
    this.skyMat.uniforms.uSkyStream.value = s.stream;
    this.skyMat.uniforms.uBlackout.value = s.blackout;
    this.skyMat.uniforms.uInvert.value = Math.max(this.skyMat.uniforms.uInvert.value, s.inverted);
    this.skyMat.uniforms.uMirrorSky.value = Math.max(this.skyMat.uniforms.uMirrorSky.value, s.mirror);
    this.vertigo = s;
    this.vertigoBeat = beat;
  }

  setQuality(qualityId) {
    this._qualityId = qualityId;
    const q = QUALITY_PRESETS[qualityId];
    const base = q && q.renderer !== '2d' ? q : QUALITY_PRESETS.auto;
    // phone overrides (coarse pointer + small screen)
    const phone = window.matchMedia && window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 900;
    this.quality = phone && base.phone ? { ...base, ...base.phone } : base;
    this.renderScale = this.quality.scale || 0.85;
    this.post.configure({
      bloom: Boolean(this.quality.bloom),
      levels: this.quality.bloomLevels || 4,
      samples: this.quality.msaa || 0,
    });
    this.weatherGeo.setDrawRange(0, Math.min(WEATHER_MAX, this.quality.weatherCount || 0));
    this.weather.visible = (this.quality.weatherCount || 0) > 0;
    this.resize(this.width, this.height);
  }

  resize(cssWidth, cssHeight) {
    this.width = Math.max(1, Math.floor(cssWidth));
    this.height = Math.max(1, Math.floor(cssHeight));
    const cap = this.quality.dprCap || 1.5;
    this.dpr = Math.max(0.35, Math.min(window.devicePixelRatio || 1, cap) * this.renderScale);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(this.width, this.height, false);
    this.post.setSize(Math.floor(this.width * this.dpr), Math.floor(this.height * this.dpr));
  }

  /** AUTO quality: nudge the render scale to hold ~60 fps (README Lane B8). */
  _dynamicResolution(frameDt) {
    if (!this.quality.dynamic || frameDt <= 0 || frameDt > 0.25) return;
    const d = this._dyn;
    d.samples.push(frameDt);
    d.acc += frameDt;
    if (d.acc < 1.5) return;
    const sorted = d.samples.slice().sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    d.samples.length = 0;
    d.acc = 0;
    const min = this.quality.scaleMin || 0.5;
    const max = this.quality.scaleMax || 1;
    let next = this.renderScale;
    // judged against the frame budget (a 30 fps cap is not a slow phone)
    const budget = this.frameBudget || 1 / 60;
    if (median > budget * 1.2) {
      next = Math.max(min, this.renderScale - 0.1);
      d.goodWindows = 0;
    } else if (median < budget * 1.035) {
      d.goodWindows++;
      if (d.goodWindows >= 2) {
        next = Math.min(max, this.renderScale + 0.05);
        d.goodWindows = 0;
      }
    }
    if (Math.abs(next - this.renderScale) > 0.001) {
      this.renderScale = next;
      this.resize(this.width, this.height);
    }
    // Heat guard (M7): phones throttle when hot. If frames stay slow even at the lowest
    // resolution, step the extras down one at a time (reflections, bloom, weather, then a
    // 30 fps cap) for the rest of the run, and tell the player once.
    if (this.renderScale <= min + 0.001 && median > budget * 1.2) d.slowAtMin = (d.slowAtMin || 0) + 1;
    else d.slowAtMin = 0;
    if (d.slowAtMin >= 4 && (this.thermalStep || 0) < 4) {
      d.slowAtMin = 0;
      this._thermalStepDown();
    }
  }

  _thermalStepDown() {
    this.thermalStep = (this.thermalStep || 0) + 1;
    const q = { ...this.quality };
    if (this.thermalStep === 1) {
      q.mirror = false;
    } else if (this.thermalStep === 2) {
      q.bloomLevels = 2;
      this.post.configure({ bloom: Boolean(q.bloom), levels: 2, samples: q.msaa || 0 });
    } else if (this.thermalStep === 3) {
      q.weatherCount = 0;
      this.weather.visible = false;
    } else {
      this.thermalCap = true;
    }
    this.quality = q;
    if (!this.thermalNoticeShown) {
      this.thermalNoticeShown = true;
      this.thermalNotice = 'Your phone is warm: graphics stepped down to keep it smooth and cool.';
    }
  }

  /** New run: forget the heat guard's step-downs (the phone may have cooled). */
  resetThermal() {
    if (!this.thermalStep && !this.thermalCap) return;
    this.thermalStep = 0;
    this.thermalCap = false;
    this.thermalNoticeShown = false;
    if (this._qualityId) this.setQuality(this._qualityId);
  }

  // ------------------------------------------------------------------ helpers

  _color(hex) {
    let c = this._colorCache.get(hex);
    if (!c) {
      c = new THREE.Color(hex);
      if (this._colorCache.size < 512) this._colorCache.set(hex, c);
    }
    return c;
  }

  _blendBiome(biomeState) {
    const a = biomeState.current;
    const b = biomeState.next || a;
    const t = biomeState.blend || 0;
    for (const key of BIOME_KEYS) {
      this.col[key].copy(this._color(a[key])).lerp(this._color(b[key]), t);
      if (this.hueShift) this.col[key].offsetHSL(this.hueShift, 0, 0);
    }
    return { a, b, t };
  }

  // ------------------------------------------------------------------ frame

  // ---- dressing room ----
  setDressingRoom(open, runnerId) {
    this.dressingOpen = Boolean(open);
    if (this.dressingOpen && !this.dressing) this.dressing = new DressingRoomScene();
    if (this.dressing && runnerId) this.dressing.setRunner(runnerId);
  }

  rotateDressing(delta) {
    if (this.dressing) this.dressing.rotate(delta);
  }

  focusDressing(part) {
    if (this.dressing) this.dressing.setFocus(part);
  }

  _renderDressing(engine, dt) {
    this.dressing.update(engine, dt, this.width, this.height);
    const fx = this._dressFx || (this._dressFx = { center: new THREE.Vector2(0.5, 0.5), flashColor: new THREE.Color(1, 1, 1) });
    fx.time = engine.time;
    fx.speedLines = 0;
    fx.aberration = 0;
    fx.flash = 0;
    fx.chrono = 0;
    fx.aspect = this.width / this.height;
    fx.bloomStrength = 0.12; // studio: true colours, no neon haze
    fx.threshold = 4.0;
    fx.vignette = 0.15;
    this.post.render(this.dressing.scene, this.dressing.camera, fx);
  }

  // ---- photo mode (M8) ----
  setPhotoMode(on) {
    this.photoOpen = Boolean(on);
    if (this.lobby) this.lobby.setPhoto(this.photoOpen);
  }

  photoOrbit(dYaw, dPitch) {
    if (this.lobby) this.lobby.photoOrbit(dYaw, dPitch);
  }

  photoZoom(f) {
    if (this.lobby) this.lobby.photoZoom(f);
  }

  photoPose(name) {
    if (this.lobby) this.lobby.photoPose(name);
  }

  setSkyHue(h) {
    if (this.lobby) this.lobby.setSkyHue(h);
  }

  /** Grabs the next lobby frame as a canvas (right after it is drawn). */
  capture(cb) {
    this._captureCb = cb;
  }

  /** Debug only: the hand grip used for held weapons (for tuning). */
  get handGrip() {
    return HAND_GRIP;
  }

  /** The weapon shown in the lobby (equipped or previewed). */
  setLobbyWeapon(id) {
    this._lobbyWeapon = id;
    if (this.lobby) this.lobby.setWeapon(id);
  }

  /** Lobby emote button. */
  emote(name) {
    if (this.lobby) this.lobby.emote(name);
  }

  setIdleEmotes(ids) {
    this._idleEmotes = ids;
    if (this.lobby) this.lobby.setIdleEmotes(ids);
  }

  _renderLobby(engine, dt) {
    BEND.value.set(0, 0, 0, 0);
    // a photo is rendered at the phone's full resolution for that one frame
    let hiRes = false;
    if (this._captureCb) {
      const target = Math.min(window.devicePixelRatio || 1, 2.5);
      if (target > this.dpr + 0.05) {
        hiRes = true;
        this.gl.setPixelRatio(target);
        this.gl.setSize(this.width, this.height, false);
        this.post.setSize(Math.floor(this.width * target), Math.floor(this.height * target));
      }
    }
    if (!this.lobby) {
      this.lobby = new LobbyScene();
      if (this._idleEmotes) this.lobby.setIdleEmotes(this._idleEmotes);
      if (this._lobbyWeapon) this.lobby.setWeapon(this._lobbyWeapon);
    }
    const pal = engine.getPalette()[engine.player.phase] || engine.getPalette().cyan;
    const flash = this.lobby.update(engine, dt, this.width, this.height, this._color(pal.primary));
    const fx = this._lobbyFx || (this._lobbyFx = { center: new THREE.Vector2(0.5, 0.45), flashColor: new THREE.Color(1, 1, 1) });
    fx.time = engine.time;
    fx.speedLines = this.lobby.swooping && !this.reducedMotion ? Math.min(1, this.lobby.swoopT * 2) : 0;
    fx.aberration = this.lobby.swooping ? 0.006 : 0;
    fx.flash = flash * 0.9;
    fx.chrono = 0;
    fx.aspect = this.width / this.height;
    fx.bloomStrength = 0.7;
    fx.threshold = 1.15;
    fx.vignette = 0.62;
    this.post.render(this.lobby.scene, this.lobby.camera, fx);
    if (this._captureCb) {
      const cb = this._captureCb;
      this._captureCb = null;
      try {
        cb(this.gl.domElement);
      } catch (err) {
        console.warn('[photon-drift] capture failed', err);
      }
      if (hiRes) this.resize(this.width, this.height);
    }
    for (const slot of this.popupEls) if (slot.visible) {
      slot.el.style.opacity = '0';
      slot.visible = false;
    }
  }

  render(engine, frameDt = 1 / 60) {
    if (this.lost) return;
    if (engine.state === 'playing') this._dynamicResolution(frameDt);
    const dt = clamp(frameDt, 0, 0.1);
    if (this.dressingOpen && this.dressing) {
      this._renderDressing(engine, dt);
      return;
    }
    // Lobby scene while on the title screen, then a dive off the roof into the run.
    if (this._prevState === 'title' && engine.state === 'playing' && this.lobby && !this.reducedMotion) {
      this.lobby.startSwoop();
    }
    this._prevState = engine.state;
    this._running = engine.state === 'playing' && !engine.hell;
    if (this.hell3d) this.hell3d.pauseLoads = this._running;
    const flythrough = engine.state === 'title' && this.previewWorld && !(this.lobby && this.lobby.swooping);
    if (!flythrough && (engine.state === 'title' || (this.lobby && this.lobby.swooping))) {
      this._lobbyTime = (this._lobbyTime || 0) + dt;
      if (this._lobbyTime > 1.2 && !this._warmed) this._prewarm(engine);
      if (this._lobbyTime > 1.2) this._prewarmRunner(engine);
      if (this._lobbyTime > 3 && this._runWarmDone) this._prewarmHell(engine);
      this._renderLobby(engine, dt);
      this._flashIn = this.lobby.swooping ? 0.45 : 0;
      return;
    }
    if (this.lobby && this.lobby.swoopT >= 0) this.lobby.resetSwoop();
    // The Underdrift (M9): the fall, the fight and the tunnel have their own scene.
    if (engine.hell && engine.hell.phase !== 'escape') {
      this._renderHell(engine, dt);
      return;
    }
    if (this._actorsIn && this._actorsIn !== this.scene) this._moveActors(this.scene);
    this.runnerHolder.rotation.set(0, 0, 0);
    if (this._weaponShown) this._syncWeapon(engine, null);
    this._time = engine.time;
    const time = engine.time;
    const w = this.width;
    const h = this.height;
    const isTitle = engine.state === 'title';
    const isPortrait = h > w * 1.05;
    const p = engine.player;
    const zShift = engine.renderZShift || 0;
    const dist = (isTitle ? engine.demoDistance : engine.distance) - zShift;
    const farZ = engine.viewZ || PHYSICS.spawnZ;
    const motion = this.reducedMotion ? 0.12 : 1;

    // Overdrive: the deep loop in shifted colours
    this.hueShift = engine.mode === 'overdrive' && engine.state !== 'title' ? 0.42 : 0;
    const { a: biomeA, b: biomeB, t: blendT } = this._blendBiome((isTitle && this._previewBiomeState()) || engine.biomeState);
    if (!this._bendClock || time - this._bendClock > 1 || time < this._bendClock) {
      this._bendClock = time;
      this._bendAll();
    }
    this._updateVertigo(engine, dt, time);

    // --- camera: same framing as the Lite renderer (lens-shifted horizon) ---
    // gravity chambers (M9): roll the view over (~0.5 s) and move the horizon to the other side
    const flipTarget = engine.gravityFlipped && !isTitle ? 1 : 0;
    this._flip = (this._flip || 0) + (flipTarget - (this._flip || 0)) * Math.min(1, dt * 6);
    const flipE = this._flip * this._flip * (3 - 2 * this._flip);
    const horizonBase = isTitle ? (isPortrait ? 0.33 : 0.34) : isPortrait ? 0.41 : 0.43;
    const horizonFrac = horizonBase + (1 - 2 * horizonBase) * flipE;
    // A human runner gets a closer chase camera (Subway-style); the craft keeps the wide one.
    const runnerOn = this.runnerHolder.visible;
    const targetCamX = isTitle ? p.x * 0.32 : p.x * 0.44;
    const targetCamY = runnerOn
      ? isTitle ? (isPortrait ? 2.0 : 1.55) : 2.75 + p.y * 0.32
      : isTitle ? (isPortrait ? 2.65 : 1.78) : 3.55 + p.y * 0.34;
    const vs = this.vertigo || {};
    // Vertigo: the camera leans into curves and rolls a little with barrel-roll tunnels
    const targetRoll = clamp(-p.vx * 0.0085, -0.095, 0.095) * motion + (vs.curve || 0) * 420 + (vs.twist || 0) * 0.18;
    const speedT = clamp((engine.speed - PHYSICS.baseSpeed) / (PHYSICS.maxSpeed - PHYSICS.baseSpeed), 0, 1.2);
    const boostFov = (p.hyperSurgeTimer > 0 ? 0.15 : 0) + (p.boostTimer > 0 ? 0.08 : 0);
    const breath = (vs.breath || 0) * 0.035 * Math.sin((time / (this.vertigoBeat || 0.6)) * Math.PI * 2);
    const targetFov = 1 + boostFov + speedT * 0.34 + breath;
    const camK = smooth(dt, 9.05);
    this._camX += (targetCamX - this._camX) * camK;
    this._camY += (targetCamY - this._camY) * camK;
    this._camRoll += (targetRoll - this._camRoll) * camK;
    this._fov += (targetFov - this._fov) * smooth(dt, 6.3);

    const targetCamZ = runnerOn ? (isTitle ? -4.9 : -5.9) : isTitle ? -6.4 : -8.4;
    this._camZ = this._camZ === undefined ? targetCamZ : this._camZ + (targetCamZ - this._camZ) * smooth(dt, 4);
    const camZ = this._camZ;
    const baseFocal = Math.min(w * (isPortrait ? 1.12 : 0.74), h * 0.94);
    const focal = baseFocal / this._fov;
    const cam = this.camera;
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / (2 * focal)));
    cam.aspect = w / h;
    cam.far = 1400;
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[9] = -(1 - 2 * horizonFrac);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const shake = engine.shakeIntensity * 0.16 * motion;
    const shakeX = shake > 0.002 ? Math.sin(time * 67) * shake : 0;
    const shakeY = shake > 0.002 ? Math.cos(time * 53) * shake * 0.7 : 0;
    cam.position.set(this._camX + shakeX, this._camY + shakeY, -camZ);
    cam.rotation.set(0, 0, -this._camRoll + Math.PI * flipE);
    cam.updateMatrixWorld();

    // --- shared uniforms ---
    const fogNear = farZ * 0.5;
    this.scene.fog.color.copy(this.col.fogColor);
    this.scene.fog.near = fogNear + 8.4;
    this.scene.fog.far = farZ + 8.4;
    this.gl.setClearColor(this.col.fogColor, 1);
    for (const m of [this.trackMat, this.terrainMat, this.boxMat, this.mirrorMat, this.gateMat, this.decalMat]) {
      if (m.uniforms.uFar) m.uniforms.uFar.value = farZ;
      if (m.uniforms.uTime) m.uniforms.uTime.value = time;
    }
    this.trackMat.uniforms.uScroll.value = dist % 6200;
    this.terrainMat.uniforms.uScroll.value = dist;
    this.terrainMat.uniforms.uKindA.value = TERRAIN_KIND[biomeA.terrain] ?? 0;
    this.terrainMat.uniforms.uKindB.value = TERRAIN_KIND[biomeB.terrain] ?? 0;
    this.terrainMat.uniforms.uBlend.value = blendT;
    const capA = biomeA.terrain === 'snow' ? 8.5 : 0;
    const capB = biomeB.terrain === 'snow' ? 8.5 : 0;
    this.terrainMat.uniforms.uCapH.value = capA + (capB - capA) * blendT;
    const glowA = biomeA.terrain === 'lava' ? 1 : 0;
    const glowB = biomeB.terrain === 'lava' ? 1 : 0;
    this.terrainMat.uniforms.uValleyGlow.value = glowA + (glowB - glowA) * blendT;
    // real worlds (M9): where the road turns to the world, and how far sky/terrain have turned
    const pw = isTitle && this.previewWorld;
    const pwWorld = pw && pw.real ? REAL_WORLD_BY_ID[pw.real] : null;
    const worldNow = engine.world && !isTitle ? engine.world : pwWorld ? { id: pwWorld.id, gear: pwWorld.gear, startM: dist - 400, endM: dist + 1e7, blend: 1, inside: true } : null;
    const worldW = worldNow ? worldNow.blend : 0;
    const worldKind = worldNow ? WORLD_KIND[worldNow.id] ?? 0 : 0;
    this.trackMat.uniforms.uWorldKind.value = worldKind;
    this.terrainMat.uniforms.uWorldKind.value = worldKind;
    this.skyMat.uniforms.uWorldKind.value = worldKind;
    this.trackMat.uniforms.uWorldA.value = worldNow ? worldNow.startM - dist : 1e5;
    this.trackMat.uniforms.uWorldB.value = worldNow ? worldNow.endM - dist : 1e5;
    this.terrainMat.uniforms.uReal.value = worldW;
    this.terrainMat.uniforms.uFlat.value = worldW * 11;
    this.skyMat.uniforms.uReal.value = worldW;
    const inWorld = (z) => worldNow && dist + z >= worldNow.startM - 3 && dist + z < worldNow.endM + 3;
    const terrainOn = this.quality.mountains !== false;
    for (const m of this.terrain) m.visible = terrainOn;

    const sky = this.skyMat.uniforms;
    sky.uTime.value = time;
    sky.uSilA.value = TERRAIN_KIND[biomeA.terrain] ?? 0;
    sky.uSilB.value = TERRAIN_KIND[biomeB.terrain] ?? 0;
    sky.uBlend.value = blendT;
    sky.uSil.value.copy(this.col.terrainFill).multiplyScalar(0.55);
    // Sector specials: the city overhead (Inverted Lumen), the sky mirror (Mirror Flats) and
    // telegraphed, flash-safe lightning (Storm Spire: one strike every 2.4–4.6 s at most).
    const weightOf = (id) => (biomeA.id === id ? 1 - blendT : 0) + (biomeB.id === id ? blendT : 0);
    sky.uInvert.value = Math.max(weightOf('inverted'), (this.vertigo && this.vertigo.inverted) || 0);
    sky.uMirrorSky.value = Math.max(weightOf('mirror'), (this.vertigo && this.vertigo.mirror) || 0);
    const stormW = weightOf('storm');
    const skyDt = this._skyTime === undefined ? 0 : Math.max(0, Math.min(0.1, time - this._skyTime));
    this._skyTime = time;
    this._boltTimer = (this._boltTimer ?? 2) - skyDt;
    if (stormW > 0.5 && this._boltTimer <= 0) {
      this._boltTimer = 2.4 + Math.random() * 2.2;
      this._bolt = 1;
      sky.uBoltAz.value = (Math.random() - 0.5) * 1.6;
    }
    this._bolt = (this._bolt || 0) * Math.exp(-skyDt * 9);
    const calm = this.reducedMotion || this.vertigoFx === 'off';
    sky.uFlash.value = this._bolt * stormW * (calm ? 0.2 : 1);
    this.sky.position.copy(cam.position);

    this.hemi.color.copy(this.col.skyHorizon).lerp(this._tmpColor.set(1, 1, 1), 0.35);
    this.hemi.groundColor.copy(this.col.deckNear);
    this.sun.color.copy(this.col.sunTop);

    // --- arches + pylons (scroll with interpolated distance) ---
    const tmpM = this._tmpM || (this._tmpM = new THREE.Matrix4());
    // Beat-synced world (M6): arches and pylons kick on the music's beat (well under 3/s).
    const mb = this.musicBeat;
    const kick = mb && !this.reducedMotion ? Math.exp(-mb.phase * 6) : 0;
    this.archMat.color.copy(this.col.archColor).multiplyScalar(1.35 + kick * 0.9);
    let n = 0;
    if (this.quality.arches !== false) {
      const spacing = 34;
      const off = dist % spacing;
      for (let z = spacing - off; z < farZ && n < 12; z += spacing) {
        if (inWorld(z)) continue; // the world has its own arches
        tmpM.makeTranslation(0, 0, -z);
        this.arches.setMatrixAt(n++, tmpM);
      }
    }
    this.arches.count = n;
    this.arches.instanceMatrix.needsUpdate = true;
    this.pylonMat.color.copy(this.col.railColor).multiplyScalar(1.1 + kick * 0.7);
    n = 0;
    {
      const spacing = 20;
      const off = dist % spacing;
      for (let z = spacing - off; z < farZ && n < 38; z += spacing) {
        if (inWorld(z)) continue;
        for (const side of [-1, 1]) {
          tmpM.makeTranslation(side * (TRACK_HALF_WIDTH + 1.45), 1.7, -z);
          this.pylons.setMatrixAt(n++, tmpM);
        }
      }
    }
    this.pylons.count = n;
    this.pylons.instanceMatrix.needsUpdate = true;

    // --- real-world scenery (M9) ---
    if (worldNow) this._realWorld(worldNow.id);
    for (const id in this.realWorlds || {}) this.realWorlds[id].update(dist, farZ, worldNow && worldNow.id === id ? worldNow : null, time);

    // --- obstacles ---
    this._syncObstacles(engine, zShift, farZ, time);
    this._syncMemoryGate(engine, zShift, farZ, time);
    this._syncHandMoves(engine, zShift, farZ, time);
    this._syncCollectibles(engine, zShift, farZ, time);
    this._syncHands(engine, zShift, time);
    this._syncPlayer(engine, time, speedT, dt);
    this._syncTrail(engine, zShift);
    this._syncParticles(engine, focal);
    this._syncGlass(engine.debugFreeze ? 0 : dt);
    if (this.spray || this._snowboarding) {
      if (!this.spray) this.spray = new SnowSpray(this.scene);
      const riding = this._snowboarding && p.grounded && engine.state === 'playing' && !engine.debugFreeze;
      if (this._snowboarding && p.grounded && this._wasGroundedSnow === false) this.spray.emit(26, p.x, 0.05, 0, 1.3);
      this._wasGroundedSnow = p.grounded;
      this.spray.update(engine.debugFreeze ? 0 : dt, focal * this.dpr, riding, p.x, p.vx);
    }
    this._syncWeather(engine, biomeA, biomeB, blendT, time, focal);

    // --- post ---
    const intensity = this.reducedMotion || engine.state !== 'playing'
      ? 0
      : clamp(speedT * 0.9 - 0.1 + (p.hyperSurgeTimer > 0 ? 0.6 : 0) + (p.boostTimer > 0 ? 0.35 : 0), 0, 1);
    this.flashColor.copy(this._color(engine.flashColor || '#ffffff'));
    const fx = this._fx || (this._fx = { center: new THREE.Vector2() });
    fx.time = time;
    fx.speedLines = intensity;
    fx.kaleido = (this.vertigo && this.vertigo.kaleido) || 0;
    fx.glitch = Math.max((this.vertigo && this.vertigo.glitch) || 0, (engine.glitchFx || 0) * 0.6) * (this.reducedMotion ? 0 : 1);
    fx.aberration = this.reducedMotion ? 0 : (p.hyperSurgeTimer > 0 ? 0.012 : 0) + (p.boostTimer > 0 ? 0.006 : 0) + speedT * 0.002 + (engine.glitchFx || 0) * 0.014;
    fx.flashColor = this.flashColor;
    fx.flash = clamp(engine.flashAlpha * (this.reducedMotion ? 0.2 : 0.85), 0, 0.85);
    if (this._flashIn > 0) {
      fx.flash = Math.max(fx.flash, (this._flashIn / 0.45) * 0.85);
      fx.flashColor = this._lobbyFx ? this._lobbyFx.flashColor : this.flashColor;
      this._flashIn = Math.max(0, this._flashIn - dt);
    }
    fx.chrono = p.chronoTimer > 0 ? 0.6 : 0;
    fx.center.set(0.5, 1 - horizonFrac);
    fx.aspect = w / h;
    // real worlds are daylight: less neon haze
    fx.bloomStrength = 0.72 - 0.42 * (worldW || 0);
    fx.threshold = 1.05 + 0.35 * (worldW || 0);
    fx.vignette = 0.55;
    this.post.render(this.scene, cam, fx);

    this._syncPopups(engine, cam);
  }

  _syncObstacles(engine, zShift, farZ, time) {
    const bw = this.boxWriter;
    const gw = this.gateWriter;
    const dw = this.decalWriter;
    const rw = this.rampWriter;
    bw.reset();
    gw.reset();
    dw.reset();
    rw.reset();
    let swingIdx = 0;
    this.rampMat.uniforms.uTime.value = time;
    this.rampMat.uniforms.uFog.value = this.col.fogColor;
    const pal = engine.getPalette();
    const mirrorA = this.quality.mirror ? 0.28 : 0;
    const fill = this._fillTmp || (this._fillTmp = new THREE.Color());
    const edge = this._edgeTmp || (this._edgeTmp = new THREE.Color());
    let droneIdx = 0;
    const world = engine.world && engine.state !== 'title' ? engine.world : null;
    const roadDist = engine.distance - zShift;
    const realAt = (zz) => world && WORLD_SKINS[world.id] && roadDist + zz >= world.startM && roadDist + zz < world.endM;
    const skin = world ? WORLD_SKINS[world.id] : null;

    for (let i = 0; i < engine.obstacles.length; i++) {
      const o = engine.obstacles[i];
      let z = o.z + zShift;
      if (realAt(z) && this._realObstacle(o, z, bw, dw, fill, edge, skin)) continue;
      if (o.kind === 'train' || o.kind === 'ramp') {
        // long obstacles: cull by their ends; oncoming trains are drawn further out and close faster
        let near = z - o.depth / 2;
        // It waits at the horizon (headlights on, horn), then charges and closes faster than
        // the road; it still arrives exactly when its logical distance says (fair timing).
        if (o.approach && near > 0) near = Math.min(near * (1 + o.approach), Math.max(near, farZ - 2));
        if (o.shattered || near > farZ + 4 || near + o.depth < -9) continue;
        z = near + o.depth / 2;
      } else if (o.shattered || z < -9 || z > farZ + 4) continue;
      const lift = o.yOffset || 0;
      switch (o.kind) {
        case 'pillar': {
          const moved = o.moveType === 'hand' ? '#c77dff' : o.moveType === 'rearrange' ? '#00f5ff' : o.moveType === 'glitchSwap' ? '#39ff14' : '#ff3864';
          fill.set('#2a0414');
          edge.copy(this._color(moved)).multiplyScalar(1.15);
          if (o.hologram) {
            // hologram decoy: scanlines, flicker and jitter (subtler once you know the trick);
            // the real pillar next to it stays rock steady
            const strong = !o.subtle;
            const fl = strong ? (Math.sin(time * 17 + o.id) > -0.2 ? 1 : 0.3) : 0.72 + 0.28 * Math.sin(time * 13 + o.id);
            const jx = (strong ? 0.1 : 0.035) * Math.sin(time * 57 + o.id * 3);
            fill.multiplyScalar(0.5);
            edge.multiplyScalar(fl);
            bw.push({ iPos: [o.x + jx, lift + o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [10, fl, 0] });
          } else {
            bw.push({ iPos: [o.x, lift + o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [3, 1, mirrorA] });
          }
          break;
        }
        case 'barrier':
          fill.set('#2b1d02');
          edge.copy(this._color('#ffd166'));
          bw.push({ iPos: [o.x, o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [1, 1, mirrorA] });
          break;
        case 'beam': {
          fill.set('#04122e');
          edge.copy(this._color('#4d9dff'));
          if (o.trap === 'ceiling') edge.copy(this._color('#39ff14'));
          bw.push({ iPos: [o.x, o.bottomY + lift + o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [2, 1, lift > 0.05 ? 0 : mirrorA] });
          for (const s of [-1, 1]) {
            bw.push({ iPos: [o.x + s * (o.width / 2 - 0.08), (o.bottomY + lift) / 2, z], iSize: [0.12, o.bottomY + lift, 0.12], iFill: fill, iEdge: edge, iData: [0, 0.8, mirrorA] });
          }
          break;
        }
        case 'phaseGate': {
          // gate flip trap: the colour flickers (6 Hz, flash-safe) before it really changes
          // phase storm (Vertigo V3): colours flicker until the gate is ~0.9 s away, then hold true
          const storm = this.vertigo && this.vertigo.storm > 0.3 && o.z > engine.speed * 0.9;
          const other = o.phase === 'cyan' ? 'magenta' : 'cyan';
          const shown = o.flipTell && Math.floor(time * 4) % 2 === 1 ? o.flipTo : storm && Math.floor(time * 4 + o.lane) % 2 === 1 ? other : o.phase;
          const ph = pal[shown] || pal.cyan;
          const matched = engine.player.phase === o.phase || engine.player.hyperSurgeTimer > 0;
          fill.copy(this._color(ph.primary)).multiplyScalar(0.35);
          edge.copy(this._color(ph.primary));
          gw.push({ iPos: [o.x, o.height / 2, z], iSize: [o.width, o.height, 0.36], iFill: fill, iEdge: edge, iData: [4, matched ? 1 : 0, 0] });
          break;
        }
        case 'drone': {
          let model = this.drones[droneIdx];
          if (!model) {
            model = buildDrone();
            this.drones.push(model);
            this.scene.add(model.group);
          }
          droneIdx++;
          const bob = Math.sin(time * 8 + o.id) * 0.16;
          model.group.visible = true;
          model.group.position.set(o.x, 1.0 + bob, -z);
          model.update(time, o.id, 1.0 + bob);
          break;
        }
        case 'gap':
          if (o.collapse && !o.dropped) {
            // M9: an intact slab with seams; cracks spread and glow as it is about to go
            const k = o.crack || 0;
            dw.push({ iPos: [o.x, 0.02, z], iSize: [o.width * 0.98, 1, o.depth], iColor: this._tmpColor.setRGB(Math.max(0.04, k), 0.35 * k, 0.08 * k), iKind: 7 });
            break;
          }
          dw.push({ iPos: [o.x, 0.015, z], iSize: [o.width, 1, o.depth], iColor: this._color('#ff5a1f'), iKind: 0 });
          if (o.collapse && o.dropT < 0.6) {
            // the slab falls away into the dark (shrinks and dims inside the hole)
            const f = 1 - o.dropT / 0.6;
            dw.push({ iPos: [o.x, 0.025, z], iSize: [o.width * 0.95 * f, 1, o.depth * f], iColor: this._tmpColor.setRGB(f, 0.35 * f, 0.08 * f), iKind: 7 });
          }
          break;
        case 'train': {
          const danger = o.oncoming;
          fill.set(danger ? '#1c0408' : '#04161f');
          edge.copy(this._color(danger ? '#ff2b55' : '#00e5ff')).multiplyScalar(danger ? 1.25 : 0.95);
          bw.push({ iPos: [o.x, o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [danger ? 6 : 5, 0.7, mirrorA] });
          // roof light strip (the second level reads at a glance)
          bw.push({ iPos: [o.x, o.height + 0.03, z], iSize: [o.width * 0.86, 0.06, o.depth * 0.97], iFill: fill, iEdge: this._tmpColor.copy(edge).multiplyScalar(0.8), iData: [0, 0.55, 0] });
          if (danger && z - o.depth / 2 > 4) {
            const nearZ = z - o.depth / 2;
            const len = Math.min(26, nearZ - 2);
            dw.push({ iPos: [o.x, 0.02, nearZ - len / 2], iSize: [o.width * 0.95, 1, len], iColor: this._color('#fff2d6'), iKind: 5 });
          }
          break;
        }
        case 'ramp':
          fill.set('#04140a');
          edge.copy(this._color('#39ff14'));
          rw.push({ iPos: [o.x, o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [9, 1, 0] });
          break;
        case 'car': {
          fill.set('#1a1004');
          edge.copy(this._color('#ff9e00'));
          const y0 = o.bottomY + lift;
          bw.push({ iPos: [o.x, y0 + o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [7, 1, mirrorA] });
          // indicators blink 3x on the side it is moving to, before it moves
          const signalling = o.moveType === 'car' && o.rearrangeProgress > 0 && o.rearrangeProgress < 0.42;
          const on = signalling && Math.floor(time * 5) % 2 === 0;
          for (const side of [-1, 1]) {
            const lit = on && side === o.signal;
            const c = this._tmpColor.copy(this._color('#ffb000')).multiplyScalar(lit ? 3.2 : 0.25);
            bw.push({ iPos: [o.x + side * (o.width / 2 - 0.14), y0 + o.height * 0.42, z - o.depth / 2 - 0.03], iSize: [0.3, 0.18, 0.06], iFill: c, iEdge: c, iData: [0, 1, 0] });
          }
          // hover glow under the car
          dw.push({ iPos: [o.x, 0.02, z], iSize: [o.width * 0.9, 1, o.depth * 0.9], iColor: this._color('#ff9e00'), iKind: 4 });
          break;
        }
        case 'swing': {
          fill.set('#22041c');
          edge.copy(this._color('#ff2bd6'));
          const by = o.bottomY + o.height / 2;
          bw.push({ iPos: [o.x, by, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [o.high ? 2 : 1, 1, mirrorA] });
          let model = this.swings[swingIdx];
          if (!model) {
            model = this._buildSwing();
            this.swings.push(model);
            this.scene.add(model.group);
          }
          swingIdx++;
          model.group.visible = true;
          model.update(o.x, by + o.height / 2, -z);
          // arc trail on the floor
          dw.push({ iPos: [o.baseX, 0.03, z], iSize: [o.swingAmp * 2 + 1.4, 1, 0.45], iColor: this._color('#ff2bd6'), iKind: 3 });
          break;
        }
        case 'crater': {
          if (o.slammed) {
            dw.push({ iPos: [o.x, 0.015, z], iSize: [o.width, 1, o.depth], iColor: this._color('#c77dff'), iKind: 0 });
          } else {
            const sp = o.slamProgress || 0;
            const pulse = 0.6 + 0.4 * Math.sin(time * 12);
            dw.push({ iPos: [o.x, 0.025, z], iSize: [1.2 + sp * 1.6, 1, 1.6 + sp * 2.4], iColor: this._tmpColor.copy(this._color('#c77dff')).multiplyScalar(0.4 + sp * pulse), iKind: 4 });
          }
          break;
        }
        case 'sweep': {
          // a thin bar across the whole road at the hand's height says "jump" or "slide"
          fill.set('#14041f');
          edge.copy(this._color('#c77dff'));
          const y = o.high ? o.bottomY + 0.1 : o.height - 0.1;
          bw.push({ iPos: [0, y, z], iSize: [o.width, 0.12, 0.3], iFill: fill, iEdge: edge, iData: [0, 0.9, 0] });
          if (!o.high) dw.push({ iPos: [0, 0.03, z], iSize: [o.width, 1, 0.5], iColor: this._color('#c77dff'), iKind: 3 });
          break;
        }
        case 'finger':
          fill.set('#12031d');
          edge.copy(this._color('#c77dff')).multiplyScalar(0.8);
          bw.push({ iPos: [o.x, o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [3, 0.7, mirrorA] });
          break;
        case 'pinch':
          fill.set('#100318');
          edge.copy(this._color('#c77dff'));
          bw.push({ iPos: [o.x, o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [0, 0.8, mirrorA] });
          break;
        case 'popup': {
          const risen = o.rise || 0;
          fill.set('#2a0a02');
          edge.copy(this._color('#ff5a1f')).multiplyScalar(1.1);
          if (risen > 0) bw.push({ iPos: [o.x, lift + o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill, iEdge: edge, iData: [3, 1, risen >= 1 ? mirrorA : 0] });
          if (risen < 1) {
            const pulse = 0.55 + 0.45 * Math.sin(time * 10);
            dw.push({ iPos: [o.x, 0.025, z], iSize: [2.2, 1, 2.6], iColor: this._tmpColor.copy(this._color('#ff5a1f')).multiplyScalar(pulse), iKind: 4 });
          }
          break;
        }
        case 'boostPad':
          dw.push({ iPos: [o.x, 0.02, z], iSize: [o.width, 1, o.depth], iColor: this._color('#39ff14'), iKind: 1 });
          break;
        case 'brakePad':
          if (!o.hidden) dw.push({ iPos: [o.x, 0.02, z], iSize: [o.width, 1, o.depth], iColor: this._color('#ff2b55'), iKind: 1 });
          break;
        case 'crumble':
          if (o.slammed) dw.push({ iPos: [o.x, 0.015, z], iSize: [o.width, 1, o.depth], iColor: this._color('#39ff14'), iKind: 0 });
          else if (o.told) dw.push({ iPos: [o.x, 0.025, z], iSize: [2.2, 1, 3.6], iColor: this._tmpColor.copy(this._color('#39ff14')).multiplyScalar(0.4 + 0.8 * (o.crumbleProgress || 0)), iKind: 4 });
          break;
        default:
          break;
      }
      // Telegraphs: target bracket for rearranging rows, rail for gliders.
      // Glitch tell (traps): a burst of RGB blocks on the road where the trick is about to fire
      if (o.trap && o.told && !o.hologram && o.z > engine.speed * 0.45 && z > 2) {
        const wide = o.trap === 'ceiling' || o.trap === 'gateFlip';
        if (!wide || o.lane === 0) dw.push({ iPos: [wide ? 0 : o.x, 0.035, z - 1.5], iSize: [wide ? 7.6 : 2.3, 1, 3.2], iColor: this._color('#39ff14'), iKind: 6 });
      }
      if (o.moveType === 'car' && o.rearrangeProgress > 0 && o.rearrangeProgress < 1 && z > 2) {
        dw.push({ iPos: [o.targetX, 0.03, z], iSize: [2.2, 1, 3.6], iColor: this._tmpColor.copy(this._color('#ffb000')).multiplyScalar(0.7), iKind: 2 });
      } else if ((o.moveType === 'rearrange' || o.moveType === 'hand') && o.rearrangeProgress > 0 && o.rearrangeProgress < 1 && z > 2) {
        const pulse = 0.6 + 0.4 * Math.sin(time * 14);
        dw.push({ iPos: [o.targetX, 0.03, z], iSize: [2.2, 1, 1.8], iColor: this._tmpColor.copy(this._color(o.moveType === 'hand' ? '#c77dff' : '#00f5ff')).multiplyScalar(pulse), iKind: 2 });
      } else if (o.moveType === 'glide' && z > 0) {
        dw.push({ iPos: [o.baseX, 0.03, z], iSize: [o.glideAmp * 2 + 1.6, 1, 0.5], iColor: this._color('#ff9e00'), iKind: 3 });
      }
    }
    for (let i = droneIdx; i < this.drones.length; i++) this.drones[i].group.visible = false;
    for (let i = swingIdx; i < this.swings.length; i++) this.swings[i].group.visible = false;
    rw.commit();
    bw.commit();
    gw.commit();
    dw.commit();
    this.mirror.visible = mirrorA > 0;
  }

  /**
   * Memory gate (GAME-DESIGN §10): a hexagonal portal where the next sector begins; the world
   * morphs into the next memory as you run through it.
   */
  _syncMemoryGate(engine, zShift, farZ, time) {
    if (!this.memoryGate) {
      const group = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1) });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.3, 8, 6), ringMat);
      ring.rotation.z = Math.PI / 6;
      const inner = new THREE.Mesh(new THREE.TorusGeometry(7.7, 0.08, 6, 6), ringMat);
      inner.rotation.z = Math.PI / 6;
      const discMat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uAlpha: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 uColor; uniform float uTime; uniform float uAlpha; varying vec2 vUv; void main(){ vec2 c = vUv - 0.5; float r = length(c) * 2.0; float rings = 0.5 + 0.5 * sin(r * 26.0 - uTime * 5.0); float a = (0.08 + 0.18 * rings) * smoothstep(1.0, 0.6, r) * uAlpha; gl_FragColor = vec4(uColor * a * 2.0, a); }',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(7.7, 6), discMat);
      disc.rotation.z = Math.PI / 6;
      group.add(ring, inner, disc);
      group.visible = false;
      this.scene.add(group);
      this.memoryGate = { group, ringMat, discMat, state: {} };
    }
    const g = this.memoryGate;
    const fixed = engine._themeFixedIndex ? engine._themeFixedIndex() : null;
    if (engine.state !== 'playing' || fixed !== null) {
      g.group.visible = false;
      return;
    }
    const gateAbs = getNextSectorGate(engine.distance);
    const z = gateAbs - engine.distance + zShift;
    if (z > farZ || z < -6) {
      g.group.visible = false;
      return;
    }
    const next = getBiomeStateForDistance(gateAbs + 1, null, g.state).next;
    g.group.visible = true;
    g.group.position.set(0, 0.6, -z);
    g.ringMat.color.copy(this._color(next.archColor)).multiplyScalar(2.6);
    g.discMat.uniforms.uColor.value.copy(this._color(next.skyHorizon));
    g.discMat.uniforms.uTime.value = time;
    g.discMat.uniforms.uAlpha.value = Math.min(1, z / 30);
  }

  /** The Architect's hands for slam, sweep, finger wall, pinch and flick (GAME-DESIGN §5). */
  _syncHandMoves(engine, zShift, farZ, time) {
    let n = 0;
    const speed = Math.max(20, engine.speed);
    const pose = this._handPose || (this._handPose = {});
    const use = (fill) => {
      let model = this.moveHands[n];
      if (!model) {
        model = buildHand();
        // brighter, whiter rim than the grab hand so the giant hands read on purple skies
        model.material.uniforms.uRim.value.set('#ead1ff');
        model.material.uniforms.uRimBoost.value = 4.2;
        model.material.uniforms.uCore.value.set('#5b2391');
        model.material.uniforms.uPower.value = 1.15;
        this.moveHands.push(model);
        this.scene.add(model.group);
      }
      n++;
      model.group.visible = true;
      for (const k of Object.keys(pose)) delete pose[k];
      Object.assign(pose, { pose: true, id: 0, alpha: 1, curl: 0, scale: 1.6 }, fill);
      model.update(pose, time);
    };
    for (const o of engine.obstacles) {
      if (o.shattered) continue;
      const kind = o.kind;
      if (kind !== 'crater' && kind !== 'sweep' && kind !== 'finger' && kind !== 'pinch' && kind !== 'flick') continue;
      let z = o.z + zShift;
      if (kind === 'pinch') z = Math.max(z - o.depth / 2, Math.min(z + o.depth / 2, 6)); // the hand rides the near end
      if (z > farZ || z < -6) continue;
      if (kind === 'crater') {
        const sp = o.slamProgress || 0;
        // hovers high, drops fast, then lifts away and fades well before you arrive
        const lift = o.slammed ? Math.min(1, (speed * 0.95 - o.z) / (speed * 0.45)) : 0;
        const alpha = o.slammed ? 1 - lift : Math.min(1, (speed * 2.4 - o.z) / (speed * 0.4));
        if (alpha <= 0.02) continue;
        const y = o.slammed ? 1.2 + lift * 7 : 1.2 + Math.pow(1 - sp, 2) * 7;
        use({ px: o.x, py: y, pz: -z + 1.5, alpha, curl: 0, scale: 3.2, id: o.id });
      } else if (kind === 'sweep') {
        // waits at the side, then swipes across every lane right as it reaches you
        const tt = Math.max(-1, Math.min(1, o.sweepT ?? 1));
        const x = -(o.side || 1) * 11 * tt;
        use({ px: x, py: o.high ? o.bottomY + 0.85 : 0.6, pz: -z, rz: (o.side || 1) * Math.PI / 2, curl: 0.05, scale: 2.6, alpha: Math.min(1, (farZ - z) / 30) });
      } else if (kind === 'finger') {
        // fingers up, palm toward you: one hand per blocked lane
        use({ px: o.x, py: 0.9, pz: -z, rx: Math.PI, curl: 0.1 + 0.08 * Math.sin(time * 3 + o.lane), scale: 2.1, alpha: 1 });
      } else if (kind === 'pinch') {
        use({ px: o.x, py: 3.4, pz: -z, curl: 0.15, scale: 3.0, alpha: 1 });
      } else if (kind === 'flick') {
        if (o.trap) continue;
        const since = o.triggered ? time - (o.flickT || (o.flickT = time)) : 0;
        const alpha = o.triggered ? Math.max(0, 1 - since * 1.6) : Math.min(1, (speed * 1.5 - o.z) / (speed * 0.4));
        if (alpha <= 0.02) continue;
        use({ px: o.x - (o.side || 1) * 1.6, py: 1.8, pz: -z, curl: o.triggered ? 0 : 0.95, scale: 1.7, alpha });
      }
    }
    for (let i = n; i < this.moveHands.length; i++) this.moveHands[i].group.visible = false;
  }

  /** Ghost racing (M6): a see-through runner where the recorded run was at this moment. */
  _syncRaceGhost(engine, dt, zShift, farZ, speedT) {
    const gs = engine.state === 'playing' ? raceGhostState(engine) : null;
    if (!gs) {
      if (this.ghostRunner) this.ghostRunner.group.visible = false;
      return;
    }
    const runnerId = engine.runnerId || 'kai';
    if (!this.ghostRunner || this.ghostRunnerId !== runnerId) {
      if (this.ghostRunner) {
        this.scene.remove(this.ghostRunner.group);
        this.ghostRunner.dispose();
      }
      this.ghostRunner = createRunner(runnerId, { ghost: true });
      this.ghostRunnerId = runnerId;
      this.ghostRunner.ready.catch(() => {});
      this.scene.add(this.ghostRunner.group);
    }
    const r = this.ghostRunner;
    const z = gs.distance - engine.distance + zShift;
    if (!r.loaded || z > farZ || z < -8) {
      r.group.visible = false;
      return;
    }
    r.group.visible = true;
    r.group.position.set(gs.x, gs.y, -z);
    const fake = this._ghostFake || (this._ghostFake = { state: 'playing', time: 0, duck: false, player: { grounded: true, vy: 0, vx: 0, health: 3, boardTimer: 0, x: gs.x, y: gs.y }, isDucking: () => this._ghostFake.duck });
    const p = fake.player;
    p.vy = dt > 0 ? (gs.y - p.y) / dt : 0;
    p.vx = dt > 0 ? (gs.x - p.x) / dt : 0;
    p.grounded = Math.abs(p.vy) < 0.6;
    p.x = gs.x;
    p.y = gs.y;
    p.boardTimer = gs.flags & 4 ? 1 : 0;
    fake.duck = Boolean(gs.flags & 1);
    fake.time = engine.time;
    r.rim.color.value.setRGB(0.35, 1.5, 1.9);
    r.update(fake, dt, speedT);
  }

  /** Swing arm: a glowing rod from an overhead pivot down to the bob (the bob is a box). */
  _buildSwing() {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: hdr('#ff2bd6', 2.2) });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), mat);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: hdr('#ff9be8', 2.6) }));
    group.add(rod, hub);
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    return {
      group,
      update(x, y, z) {
        from.set(0, SWING_PIVOT_Y, z);
        to.set(x, y, z);
        hub.position.copy(from);
        dir.subVectors(to, from);
        const len = dir.length();
        rod.position.addVectors(from, to).multiplyScalar(0.5);
        rod.scale.set(1, len, 1);
        rod.quaternion.setFromUnitVectors(up, dir.normalize());
      },
    };
  }

  _syncCollectibles(engine, zShift, farZ, time) {
    const tmpM = this._tmpM;
    const q = this._q || (this._q = new THREE.Quaternion());
    const s = this._s || (this._s = new THREE.Vector3());
    const v = this._v || (this._v = new THREE.Vector3());
    const yAxis = this._yAxis || (this._yAxis = new THREE.Vector3(0, 1, 0));
    let n = 0;
    let nt = 0;
    let nc = 0;
    for (const list of this.powerups.values()) for (const m of list) m.used = false;
    this.shardMat.uniforms.uTime.value = time;
    for (let i = 0; i < engine.collectibles.length; i++) {
      const item = engine.collectibles[i];
      const z = item.z + zShift;
      if (item.collected || z < -6 || z > farZ) continue;
      const bob = Math.sin(time * 5.2 + item.id) * 0.14;
      if (item.kind === 'crystal') {
        if (nc >= 8) continue;
        q.setFromAxisAngle(yAxis, time * 2.2 + item.id);
        s.set(0.85, 1.35, 0.85);
        v.set(item.x, item.y + bob, -z);
        tmpM.compose(v, q, s);
        this.crystals.setMatrixAt(nc++, tmpM);
        continue;
      }
      if (item.kind === 'token') {
        if (nt >= 24) continue;
        q.setFromAxisAngle(yAxis, time * 3 + item.id);
        s.set(1, 1, 1);
        v.set(item.x, item.y + bob, -z);
        tmpM.compose(v, q, s);
        this.tokens.setMatrixAt(nt++, tmpM);
        continue;
      }
      if (item.kind === 'shard') {
        if (n >= MAX_SHARDS) continue;
        q.setFromAxisAngle(yAxis, time * 3.2 + item.id);
        s.set(1, 1, 1);
        v.set(item.x, item.y + bob, -z);
        tmpM.compose(v, q, s);
        this.shards.setMatrixAt(n++, tmpM);
      } else {
        let list = this.powerups.get(item.kind);
        if (!list) {
          list = [];
          this.powerups.set(item.kind, list);
        }
        let model = list.find((m) => !m.used);
        if (!model) {
          const spec = POWERUP_SPECS[item.kind] || POWERUP_SPECS.shield;
          model = buildPowerup(item.kind, spec.color);
          list.push(model);
          this.scene.add(model.group);
        }
        model.used = true;
        model.group.visible = true;
        model.group.position.set(item.x, item.y + bob, -z);
        model.update(time, item.id);
      }
    }
    this.shards.count = n;
    this.tokens.count = nt;
    this.crystals.count = nc;
    this.crystals.instanceMatrix.needsUpdate = true;
    this.tokens.instanceMatrix.needsUpdate = true;
    this.shards.instanceMatrix.needsUpdate = true;
    for (const list of this.powerups.values()) for (const m of list) if (!m.used) m.group.visible = false;
  }

  _syncHands(engine, zShift, time) {
    let i = 0;
    for (const hand of engine.phantomHands) {
      if (hand.alpha <= 0.02 || hand.anchorZ + zShift < 2) continue;
      let model = this.hands[i];
      if (!model) {
        model = buildHand();
        this.hands.push(model);
        this.scene.add(model.group);
      }
      i++;
      model.group.visible = true;
      const shifted = this._handTmp || (this._handTmp = {});
      Object.assign(shifted, hand);
      shifted.anchorZ = hand.anchorZ + zShift;
      model.update(shifted, time);
    }
    for (let k = i; k < this.hands.length; k++) this.hands[k].group.visible = false;
  }

  /**
   * Snow World skins (M9): same hitboxes, real materials. Pillars are ice blocks, barriers log
   * fences, beams icicle bars on timber posts, trains red snowcats, chasms icy crevasses.
   * Returns false for anything that keeps its usual look.
   */
  _realObstacle(o, z, bw, dw, fill, edge, skin = WORLD_SKINS.snow) {
    const lift = o.yOffset || 0;
    const cap = skin.cap;
    switch (o.kind) {
      case 'pillar':
        if (o.hologram) return false;
        bw.push({ iPos: [o.x, lift + o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill.set(skin.pillar[1]), iEdge: edge.set('#ffffff'), iData: [skin.pillar[0], cap, 0] });
        return true;
      case 'barrier':
        bw.push({ iPos: [o.x, o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill.set(skin.barrier[1]), iEdge: edge.set('#ffffff'), iData: [skin.barrier[0], cap, 0] });
        return true;
      case 'beam':
        bw.push({ iPos: [o.x, o.bottomY + lift + o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill.set(skin.beam[1]), iEdge: edge.set('#ffffff'), iData: [skin.beam[0], cap, 0] });
        for (const s of [-1, 1]) {
          bw.push({ iPos: [o.x + s * (o.width / 2 - 0.1), (o.bottomY + lift) / 2, z], iSize: [0.18, o.bottomY + lift, 0.18], iFill: fill.set(skin.post[1]), iEdge: edge.set('#ffffff'), iData: [skin.post[0], cap, 0] });
        }
        return true;
      case 'train':
        bw.push({ iPos: [o.x, o.height / 2, z], iSize: [o.width, o.height, o.depth], iFill: fill.set(o.oncoming ? skin.train[1] : skin.train[0]), iEdge: edge.set('#ffffff'), iData: [13, cap, 0] });
        return true;
      case 'gap':
        if (o.collapse) return false;
        dw.push({ iPos: [o.x, 0.015, z], iSize: [o.width, 1, o.depth], iColor: this._tmpColor.set(skin.pit[1]), iKind: skin.pit[0] });
        return true;
      default:
        return false;
    }
  }

  /** A real world's scenery, built once. */
  _realWorld(id) {
    if (!this.realWorlds) this.realWorlds = {};
    if (!this.realWorlds[id]) this.realWorlds[id] = buildRealWorld(id, this.scene);
    return this.realWorlds[id];
  }

  /** A real world's board, built once. */
  _worldBoard(gear) {
    if (!this.worldBoards) this.worldBoards = {};
    if (!this.worldBoards[gear]) {
      const b = (WORLD_GEAR[gear] || WORLD_GEAR.snowboard).build();
      b.group.visible = false;
      this.scene.add(b.group);
      this.worldBoards[gear] = b;
    }
    return this.worldBoards[gear];
  }

  /** The biome a hub flythrough shows (a sector, or a real world). */
  _previewBiomeState() {
    const pw = this.previewWorld;
    if (!pw) return null;
    const b = pw.real ? REAL_WORLD_BY_ID[pw.real] && REAL_WORLD_BY_ID[pw.real].biome : BIOMES[pw.biomeIndex];
    if (!b) return null;
    const s = this._pvState || (this._pvState = {});
    s.current = b;
    s.next = b;
    s.blend = 0;
    s.index = b.index;
    return s;
  }

  /** Fight camera (main.js input): turn it, switch views, read where it looks. */
  turnFightCamera(dYaw, dPitch) {
    if (this.hell3d) this.hell3d.turnCamera(dYaw, dPitch);
  }

  setFightView(v) {
    this._fightView = v;
    if (this.hell3d) this.hell3d.setView(v);
  }

  fightCameraYaw() {
    return this.hell3d ? this.hell3d.camYaw : 0;
  }

  /** Moves the runner and the particle layer between the run scene and the Underdrift. */
  _moveActors(scene) {
    this._actorsIn = scene;
    scene.add(this.runnerHolder);
    scene.add(this.points);
    for (const r of this.rings) scene.add(r);
  }

  _syncWeapon(engine, weaponId) {
    const runner = this.runners[engine.runnerId || 'kai'];
    if (!runner || !runner.loaded) return;
    if (this._weaponShown === weaponId && this._weaponRunner === runner) return;
    if (this._weaponRunner && this._weaponRunner !== runner) this._weaponRunner.attachToHand(null);
    this._weaponShown = weaponId;
    this._weaponRunner = runner;
    runner.attachToHand(weaponId ? buildWeapon(weaponId) : null);
  }

  _ensureHell() {
    if (!this.hell3d) {
      this.hell3d = new HellScene();
      if (this._fightView) this.hell3d.setView(this._fightView);
    }
    return this.hell3d;
  }

  /**
   * The Underdrift, compiled in the lobby (owner 2026-11-30: "a lag when we fall into the gap"):
   * the hell scene, the runner and its weapon under hell light, and one of each monster once they
   * have loaded, all compiled for the post-processing target. Falling in then costs nothing.
   */
  _prewarmHell(engine) {
    if (this._hellWarm === 'done' || this._hellWarm === 'busy' || this._hellWarm === 'monsters') return;
    if (this._hellWarm === 'monsters-redo') {
      this._hellWarm = 'monsters';
      const hs0 = this._ensureHell();
      const views0 = hs0.warmMonsters();
      const wait0 = () => {
        if (views0.every((v) => v.loaded)) this._hellWarmPass(() => (this._hellWarm = 'done'));
        else setTimeout(wait0, 500);
      };
      wait0();
      return;
    }
    const runner = this.runners[engine.runnerId || 'kai'];
    if (!runner || !runner.loaded) return;
    const hs = this._ensureHell();
    // set the hell scene up as a fight would see it (everything shown, the runner and a weapon in it)
    const stage = () => {
      const undo = hs.showAllForCompile();
      const wasIn = this._actorsIn;
      this._moveActors(hs.scene);
      const holderVis = this.runnerHolder.visible;
      this.runnerHolder.visible = true;
      runner.group.visible = true;
      this._syncWeapon(engine, engine.weapon && engine.weapon !== 'fists' ? engine.weapon : 'katana');
      return () => {
        undo();
        this._syncWeapon(engine, null);
        this.runnerHolder.visible = holderVis;
        if (wasIn) this._moveActors(wasIn);
      };
    };
    const withTarget = (fn) => {
      const prev = this.gl.getRenderTarget();
      try {
        if (this.post && this.post.sceneRT) this.gl.setRenderTarget(this.post.sceneRT);
        return fn();
      } finally {
        this.gl.setRenderTarget(prev);
      }
    };
    const pass = async (then) => {
      const stageName = this._hellWarm === 'monsters' ? 'monsters' : 'scene';
      this._hellWarm = 'busy';
      // a run started meanwhile: never stall it; finish the warm-up next time you are in the lobby
      const abort = () => {
        this._hellWarm = stageName === 'monsters' ? 'monsters-redo' : undefined;
      };
      // compile a few distinct materials at a time (a whole scene at once would hold up a run that
      // starts meanwhile while the driver works through the queue)
      let unstage = stage();
      const all = [];
      const items = [];
      const seen = new Set();
      hs.scene.traverse((o) => {
        if (!(o.isMesh || o.isPoints || o.isLine)) return;
        all.push([o, o.visible]);
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const key = mats.map((m) => m && m.uuid).join(',') + (o.isSkinnedMesh ? ':s' : o.isInstancedMesh ? ':i' : o.isPoints ? ':p' : '');
        if (seen.has(key)) return;
        seen.add(key);
        items.push(o);
      });
      unstage();
      for (let i = 0; i < items.length; i += 5) {
        if (this._running) return abort();
        unstage = stage();
        const chunk = new Set(items.slice(i, i + 5));
        for (const [o] of all) if (!chunk.has(o)) o.visible = false;
        let p;
        try {
          p = withTarget(() => (this.gl.compileAsync ? this.gl.compileAsync(hs.scene, hs.camera) : (this.gl.compile(hs.scene, hs.camera), Promise.resolve())));
        } finally {
          for (const [o, v] of all) o.visible = v;
          unstage();
        }
        await p.catch(() => {});
        await new Promise((r) => setTimeout(r, 30));
      }
      {
        if (this._running) return abort();
        // and one real draw into the offscreen target: some drivers (ANGLE on Windows) only finish a
        // shader on its first draw, which would otherwise land on the first frame of the fall
        unstage = stage();
        const culled = [];
        hs.scene.traverse((o) => {
          if (o.isMesh || o.isPoints || o.isLine) {
            culled.push([o, o.frustumCulled]);
            o.frustumCulled = false;
          }
        });
        try {
          withTarget(() => this.gl.render(hs.scene, hs.camera));
        } catch (err) {
          console.warn('[photon-drift] hell warm draw skipped', err);
        }
        for (const [o, fc] of culled) o.frustumCulled = fc;
        unstage();
        then();
      }
    };
    this._hellWarmPass = pass;
    pass(() => {
      // then the monsters: one of each model, once they have all loaded
      const views = hs.warmMonsters();
      const wait = () => {
        if (views.every((v) => v.loaded)) pass(() => (this._hellWarm = 'done'));
        else setTimeout(wait, 500);
      };
      this._hellWarm = 'monsters';
      wait();
    });
  }

  _renderHell(engine, dt) {
    BEND.value.set(0, 0, 0, 0);
    this._ensureHell();
    const hs = this.hell3d;
    if (this._actorsIn !== hs.scene) this._moveActors(hs.scene);
    const h = engine.hell;
    const out = hs.update(engine, dt, this.width, this.height);
    const usingRunner = this._syncRunner(engine, dt, 0.6, this._tmpColor.set('#ff7a3a'));
    this.runnerHolder.visible = usingRunner && !out.fpv;
    this.runnerHolder.position.set(out.x, out.y, -out.z);
    this.runnerHolder.rotation.set(0, -out.face, 0);
    const armed = h.phase === 'intro' || h.phase === 'fight' || h.phase === 'won' || engine.state === 'gameover';
    const heldId = h.arena && h.arena.weapon ? h.arena.weapon.id : engine.weapon;
    this._syncWeapon(engine, armed && heldId !== 'fists' ? heldId : null);
    const cam = hs.camera;
    const focal = this.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    this._syncParticles(engine, focal);
    const fx = this._hellFx || (this._hellFx = { center: new THREE.Vector2(0.5, 0.5), flashColor: new THREE.Color(1, 1, 1) });
    fx.time = engine.time;
    fx.speedLines = h.phase === 'fall' || h.phase === 'cut' ? 0.55 : 0;
    fx.aberration = h.phase === 'fall' ? 0.006 : 0;
    fx.kaleido = 0;
    fx.glitch = 0;
    const ar = h.arena;
    fx.chrono = ar && ar.freezeT > 0 ? 0.6 : 0; // FREEZE TIME washes the world out
    fx.aspect = this.width / this.height;
    fx.bloomStrength = 0.85 + (ar && ar.rageT > 0 ? 0.25 : 0);
    fx.threshold = 1.0;
    fx.vignette = 0.7;
    if (out.flash > 0) {
      fx.flashColor.setRGB(1, 0.97, 0.9);
      fx.flash = Math.min(0.95, out.flash);
    } else {
      fx.flashColor.copy(this._color(engine.flashColor || '#ffffff'));
      fx.flash = clamp(engine.flashAlpha * (this.reducedMotion ? 0.2 : 0.85), 0, 0.85);
    }
    this.post.render(hs.scene, cam, fx);
    this._syncPopups(engine, cam);
  }

  _syncRunner(engine, dt, speedT, color) {
    const runnerId = engine.runnerId || 'kai';
    let runner = this.runners[runnerId];
    if (!runner) {
      runner = createRunner(runnerId);
      this.runners[runnerId] = runner;
      this.runnerHolder.add(runner.group);
      runner.ready.catch((err) => console.warn('[photon-drift] runner assets failed to load', err));
    }
    for (const [id, r] of Object.entries(this.runners)) r.group.visible = id === runnerId && r.loaded;
    if (!runner.loaded) return false;
    const p = engine.player;
    const boarding = (p.boardTimer || 0) > 0 && engine.state === 'playing';
    if (boarding && this.boardSkin !== engine.craftId) {
      if (this.board) this.scene.remove(this.board.group);
      this.board = buildBoard(engine.craftId);
      this.boardSkin = engine.craftId;
      this.scene.add(this.board.group);
    }
    // World gear (M9 + R4): each real world hands you its own board, ridden side-on, carving the lanes
    const gearId = engine.world && engine.world.inside && engine.state !== 'title' && !engine.hell ? engine.world.gear : null;
    const gearSpec = gearId ? WORLD_GEAR[gearId] : null;
    const snowGear = Boolean(gearSpec);
    const gearBoard = gearSpec ? this._worldBoard(gearId) : null;
    if (gearId !== this._gearId) {
      this._gearId = gearId;
      this._snowboarding = snowGear;
      if (gearSpec) {
        // gear up: a burst of whatever this world is made of and a flash as the board appears under you
        if (!this.spray) this.spray = new SnowSpray(this.scene);
        this.spray.setLook(gearSpec.spray[0], gearSpec.spray[1]);
        this.spray.emit(90, p.x, 0.15, 0, 1.7);
        this._flashIn = 0.22;
      }
    }
    const hoverY = gearSpec && gearSpec.hover ? gearSpec.hover + Math.sin(engine.time * 5) * 0.03 : 0;
    for (const id in this.worldBoards || {}) {
      const wb = this.worldBoards[id];
      wb.group.visible = wb === gearBoard;
    }
    if (gearBoard) {
      gearBoard.group.position.set(p.x, p.y + hoverY, 0);
      gearBoard.group.rotation.set(0, 0, THREE.MathUtils.clamp(-p.vx * 0.035, -0.35, 0.35));
    }
    runner.group.rotation.y = gearSpec && gearSpec.sideways ? -1.3 : 0;
    if (this.board) {
      this.board.group.visible = boarding && !snowGear;
      if (boarding) {
        this.board.group.position.set(p.x, p.y + 0.12, 0);
        this.board.group.rotation.z = THREE.MathUtils.clamp(-p.vx * 0.03, -0.3, 0.3);
      }
    }
    this.runnerHolder.position.set(p.x, p.y + (gearBoard ? gearBoard.deckTop + hoverY : boarding ? 0.2 : 0), 0);
    runner.rim.color.value.copy(color).multiplyScalar(0.55); // neon edge, outfit still readable
    runner.update(engine, dt, speedT);
    const blink = p.invulnTimer > 0 && engine.state === 'playing' && Math.floor(engine.time * 18) % 2 === 0;
    runner.group.visible = !blink;
    return true;
  }

  _syncPlayer(engine, time, speedT, dt = 1 / 60) {
    const p = engine.player;
    const pal0 = engine.getPalette()[p.phase];
    const runnerColor = p.hyperSurgeTimer > 0 ? this._tmpColor.setRGB(1, 1, 1) : this._tmpColor.copy(this._color(p.ghostTimer > 0 ? '#c77dff' : pal0.primary));
    const usingRunner = this._syncRunner(engine, dt, speedT, runnerColor);
    this._syncRaceGhost(engine, dt, engine.renderZShift || 0, engine.viewZ || PHYSICS.spawnZ, speedT);
    this.runnerHolder.visible = usingRunner;
    const visible = engine.state !== 'gameover';
    this.player.visible = visible;
    this.shadow.visible = visible || usingRunner;
    if (!visible) return;
    if (this.craftId !== engine.craftId) {
      if (this.craftId && this.crafts[this.craftId]) this.crafts[this.craftId].group.visible = false;
      this.craftId = engine.craftId || 'core';
      if (!this.crafts[this.craftId]) {
        this.crafts[this.craftId] = buildCraft(this.craftId);
        this.player.add(this.crafts[this.craftId].group);
      }
      this.crafts[this.craftId].group.visible = true;
    }
    const craft = this.crafts[this.craftId];
    const pal = engine.getPalette()[p.phase];
    const hyper = p.hyperSurgeTimer > 0;
    const ghost = p.ghostTimer > 0;
    const color = hyper ? this._tmpColor.setRGB(1, 1, 1) : this._tmpColor.copy(this._color(ghost ? '#c77dff' : pal.primary));
    const ducking = engine.isDucking();
    const orbY = p.y + (ducking ? PHYSICS.duckHeight * 0.5 : PHYSICS.orbRadius);
    if (usingRunner) {
      // the human replaces the craft; shield/aura/magnet wrap the body
      this.player.position.set(p.x, p.y + (ducking ? 0.45 : 0.8), 0);
      this.player.scale.setScalar(1);
    } else {
      this.player.position.set(p.x, orbY, 0);
      this.player.scale.set(p.scaleX, p.scaleY, p.scaleX);
    }
    const state = this._craftState || (this._craftState = { color: new THREE.Color(), core: new THREE.Color() });
    state.color.copy(color);
    state.core.copy(this._color(pal.core));
    state.time = time;
    state.spin = p.spinAngle;
    state.vx = p.vx;
    state.vy = p.vy;
    state.speedT = speedT;
    state.boost = p.boostTimer > 0 ? 1 : 0;
    craft.update(state);
    const blink = p.invulnTimer > 0 && !ghost && Math.floor(time * 18) % 2 === 0;
    craft.group.visible = !blink && !usingRunner;

    this.shield.visible = p.shield;
    this.shieldMat.uniforms.uOpacity.value = 0.8 + 0.15 * Math.sin(time * 6);
    this.aura.visible = ghost;
    this.magnet.visible = p.magnetTimer > 0;
    if (this.magnet.visible) {
      const pulse = 1 + 0.12 * Math.sin(time * 11);
      this.magnet.scale.setScalar(pulse);
    }
    const hf = clamp(1 - p.y * 0.22, 0.25, 1);
    this.shadow.position.set(p.x, 0.03, 0);
    this.shadow.scale.setScalar(0.9 * hf + 0.3);
    if (this._snowboarding) {
      // on snow a real shadow, not a neon glow
      this.shadowMat.uniforms.uColor.value.setRGB(0.12, 0.16, 0.24);
      this.shadowMat.uniforms.uOpacity.value = 0.35 * hf;
    } else {
      this.shadowMat.uniforms.uColor.value.copy(color);
      this.shadowMat.uniforms.uOpacity.value = 0.55 * hf;
    }
  }

  _syncTrail(engine, zShift) {
    const trail = engine.trail;
    const style = engine.trailId || 'ribbon';
    const pos = this.trailGeo.attributes.position.array;
    const colArr = this.trailGeo.attributes.aColor.array;
    const pal = engine.getPalette();
    const count = Math.min(TRAIL_N, trail.length);
    const isTitle = engine.state === 'title';
    const show = count > 2 && engine.state !== 'gameover';
    this.trailA.visible = show && !this._snowboarding; // on snow the powder spray is the trail
    this.trailB.visible = show && style === 'twin' && !this._snowboarding;
    if (!show) return;
    const c = this._trailCol || (this._trailCol = new THREE.Color());
    const halfBase = style === 'twin' ? 0.12 : 0.22;
    for (let i = 0; i < TRAIL_N; i++) {
      const node = trail[Math.min(i, count - 1)];
      const t = 1 - i / (TRAIL_N - 1);
      const zEng = node.z + (i > 0 ? zShift : 0);
      const half = halfBase * (0.25 + 0.75 * t);
      const x = node.x;
      const y = node.y - 0.05;
      pos[i * 6] = x - half;
      pos[i * 6 + 1] = y;
      pos[i * 6 + 2] = -zEng;
      pos[i * 6 + 3] = x + half;
      pos[i * 6 + 4] = y;
      pos[i * 6 + 5] = -zEng;
      if (node.hyper || style === 'prism') c.setHSL(((engine.time * 0.6 + i * 0.03) % 1 + 1) % 1, 1, 0.6);
      else if (node.ghost) c.copy(this._color('#c77dff'));
      else c.copy(this._color((pal[node.phase] || pal.cyan).primary));
      if (style === 'starlight') c.lerp(this._tmpColor.setRGB(1, 1, 1), 0.35);
      for (let k = 0; k < 2; k++) {
        colArr[i * 6 + k * 3] = c.r;
        colArr[i * 6 + k * 3 + 1] = c.g;
        colArr[i * 6 + k * 3 + 2] = c.b;
      }
    }
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trailGeo.attributes.aColor.needsUpdate = true;
    this.trailMat.uniforms.uStyle.value = style === 'pulse' ? 1 : 0;
    this.trailMat.uniforms.uTime.value = engine.time;
    this.trailA.position.x = style === 'twin' ? -0.3 : 0;
    this.trailB.position.x = 0.3;
  }

  /** Engine events the 3D world reacts to (M7: glass shards when a phase gate breaks). */
  handleEvents(events) {
    for (const ev of events) if (ev.type === 'phaseShatter') this._spawnGlass(ev.x || 0, ev.color || '#00f5ff');
  }

  _spawnGlass(x, color) {
    if (!this.glass) {
      const MAX = 56;
      const geo = new THREE.ConeGeometry(0.16, 0.7, 3);
      geo.scale(1, 1, 0.18); // thin, flat shards
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.InstancedMesh(geo, mat, MAX);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color());
      this.scene.add(mesh);
      this.glass = { mesh, pieces: [], max: MAX, m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(), p: new THREE.Vector3(), c: new THREE.Color() };
    }
    const g = this.glass;
    const base = this._color(color);
    const n = this.reducedMotion ? 6 : 14;
    for (let i = 0; i < n; i++) {
      if (g.pieces.length >= g.max) g.pieces.shift();
      g.pieces.push({
        x: x + (Math.random() - 0.5) * 2.0,
        y: 0.4 + Math.random() * 2.8,
        z: -0.3 + Math.random() * 0.6,
        vx: (Math.random() - 0.5) * 12,
        vy: 2 + Math.random() * 6,
        vz: 3 + Math.random() * 6, // towards the camera, past you
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        sx: (Math.random() - 0.5) * 18,
        sy: (Math.random() - 0.5) * 18,
        life: 0.75 + Math.random() * 0.35,
        age: 0,
        size: 0.6 + Math.random() * 0.8,
        color: base.clone().lerp(new THREE.Color(1, 1, 1), Math.random() * 0.5).multiplyScalar(2),
      });
    }
  }

  _syncGlass(dt) {
    const g = this.glass;
    if (!g) return;
    let k = 0;
    for (let i = g.pieces.length - 1; i >= 0; i--) {
      const s = g.pieces[i];
      s.age += dt;
      if (s.age >= s.life) {
        g.pieces.splice(i, 1);
        continue;
      }
      s.vy -= 16 * dt;
      s.x += s.vx * dt;
      s.y = Math.max(0.05, s.y + s.vy * dt);
      s.z += s.vz * dt;
      s.rx += s.sx * dt;
      s.ry += s.sy * dt;
      const fade = 1 - s.age / s.life;
      g.p.set(s.x, s.y, s.z);
      g.q.setFromEuler(g.e.set(s.rx, s.ry, 0));
      g.s.setScalar(s.size * (0.4 + 0.6 * fade));
      g.m.compose(g.p, g.q, g.s);
      g.mesh.setMatrixAt(k, g.m);
      g.mesh.setColorAt(k, g.c.copy(s.color).multiplyScalar(fade));
      k++;
    }
    g.mesh.count = k;
    g.mesh.instanceMatrix.needsUpdate = true;
    if (g.mesh.instanceColor) g.mesh.instanceColor.needsUpdate = true;
  }

  _syncParticles(engine, focal) {
    const pos = this.pointsGeo.attributes.position.array;
    const col = this.pointsGeo.attributes.aColor.array;
    const size = this.pointsGeo.attributes.aSize.array;
    const alpha = this.pointsGeo.attributes.aAlpha.array;
    let n = 0;
    let r = 0;
    for (let i = 0; i < engine.particles.length; i++) {
      const pt = engine.particles[i];
      const lifeT = clamp(pt.life / pt.maxLife, 0, 1);
      if (pt.kind === 'ring') {
        if (r >= RING_POOL) continue;
        const ring = this.rings[r++];
        ring.visible = true;
        ring.position.set(pt.x, Math.max(0.05, pt.y * 0.35), -pt.z);
        ring.scale.setScalar(Math.max(0.05, pt.radius * 0.3));
        ring.material.color.copy(this._color(pt.color)).multiplyScalar(1.8);
        ring.material.opacity = lifeT * 0.75;
        continue;
      }
      if (n >= MAX_POINTS) continue;
      pos[n * 3] = pt.x;
      pos[n * 3 + 1] = pt.y;
      pos[n * 3 + 2] = -pt.z;
      const c = this._color(pt.color);
      col[n * 3] = c.r;
      col[n * 3 + 1] = c.g;
      col[n * 3 + 2] = c.b;
      size[n] = (pt.size / 72) * 2.4;
      alpha[n] = lifeT;
      n++;
    }
    for (let k = r; k < this.rings.length; k++) this.rings[k].visible = false;
    this.pointsGeo.setDrawRange(0, n);
    for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) this.pointsGeo.attributes[name].needsUpdate = true;
    this.pointsMat.uniforms.uScale.value = focal * this.dpr;
  }

  _syncWeather(engine, biomeA, biomeB, blendT, time, focal) {
    if (!this.weather.visible) return;
    const u = this.weatherMat.uniforms;
    const kindA = biomeA.weather || 'none';
    const kindB = biomeB.weather || 'none';
    const kind = blendT < 0.5 ? kindA : kindB;
    const fade = blendT < 0.5 ? 1 - blendT * 2 : (blendT - 0.5) * 2;
    u.uKind.value = WEATHER_KIND[kind] || 0;
    u.uOpacity.value = kind === 'none' ? 0 : 0.9 * fade;
    u.uColor.value.copy(this._color(WEATHER_COLOR[kind] || '#ffffff'));
    u.uTime.value = time;
    u.uSpeed.value = Math.max(20, engine.speed * 0.6);
    u.uScale.value = focal * this.dpr * 0.06;
    u.uCam.value.set(this._camX, 0, 0);
  }

  _syncPopups(engine, cam) {
    const v = this._popV || (this._popV = new THREE.Vector3());
    const pops = engine.popups;
    for (let i = 0; i < this.popupEls.length; i++) {
      const slot = this.popupEls[i];
      const pop = pops[i];
      if (!pop) {
        if (slot.visible) {
          slot.el.style.opacity = '0';
          slot.visible = false;
        }
        continue;
      }
      v.set(pop.x, pop.y, -(pop.z || 0)).project(cam);
      const x = (v.x * 0.5 + 0.5) * this.width;
      const y = (-v.y * 0.5 + 0.5) * this.height;
      if (slot.text !== pop.text) {
        slot.text = pop.text;
        slot.el.textContent = pop.text;
      }
      if (slot.color !== pop.color) {
        slot.color = pop.color;
        slot.el.style.color = pop.color;
      }
      slot.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      slot.el.style.opacity = String(clamp(pop.life / pop.maxLife, 0, 1).toFixed(2));
      slot.visible = true;
    }
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this._onLost);
    this.canvas.removeEventListener('webglcontextrestored', this._onRestored);
    if (this.popupLayer) this.popupLayer.remove();
    this.post.dispose();
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.dispose();
      }
    });
    this.gl.dispose();
  }
}
