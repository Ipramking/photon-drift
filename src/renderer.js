import {
  LANE_WIDTH,
  OBSTACLE_SPECS,
  PHYSICS,
  POWERUP_SPECS,
  QUALITY_PRESETS,
  TRACK_HALF_WIDTH,
} from './config.js';
import { createRng } from './rng.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

const RGBA_CACHE = new Map();
const PARSE_CACHE = new Map();

function parseHex(hex) {
  let cached = PARSE_CACHE.get(hex);
  if (cached) return cached;
  let res = [0, 245, 255];
  if (hex && hex[0] === '#') {
    if (hex.length === 7) {
      res = [
        parseInt(hex.slice(1, 3), 16),
        parseInt(hex.slice(3, 5), 16),
        parseInt(hex.slice(5, 7), 16),
      ];
    } else if (hex.length === 4) {
      res = [
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        parseInt(hex[3] + hex[3], 16),
      ];
    }
  }
  if (PARSE_CACHE.size < 256) PARSE_CACHE.set(hex, res);
  return res;
}

function hexToRgba(hex, alpha) {
  const qAlpha = Math.round(alpha * 20) / 20; // quantize to 0.05 steps so cache hits ~99%
  const key = hex + '|' + qAlpha;
  let cached = RGBA_CACHE.get(key);
  if (cached) return cached;
  const [r, g, b] = parseHex(hex);
  cached = `rgba(${r},${g},${b},${qAlpha})`;
  if (RGBA_CACHE.size < 512) RGBA_CACHE.set(key, cached);
  return cached;
}

function lerpHex(hexA, hexB, t) {
  if (t <= 0.001) return hexA;
  if (t >= 0.999) return hexB;
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

export class NeonRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d', { alpha: false });
    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.reducedMotion = false;
    this.quality = QUALITY_PRESETS.high;

    this._camX = 0;
    this._camY = 3.5;
    this._camRoll = 0;
    this._fov = 1.0;

    // Reusable buffers & caches to eliminate per-frame GC churn on mobile!
    this._glowCache = new Map();
    this._gradCache = { key: '' };
    this._biomeCache = { key: '', biome: null };
    this._renderQueue = [];
    this._trailPts = [];

    const rng = createRng(133742);
    this.stars = Array.from({ length: 72 }, () => ({
      u: rng.range(0, 1),
      v: rng.range(0.01, 0.43),
      size: rng.range(1.0, 2.2),
      group: rng.int(0, 1),
    }));

    this.skyline = [];
    let cursor = -0.05;
    while (cursor < 1.08) {
      const w = rng.range(0.026, 0.056);
      const distFromCenter = Math.abs(cursor + w * 0.5 - 0.5);
      const maxH = distFromCenter < 0.16 ? 0.055 : 0.155;
      const h = rng.range(0.028, maxH);
      const cols = rng.int(2, 3);
      const rows = rng.int(3, 6);
      const litMask = Array.from({ length: cols * rows }, () => rng.chance(0.4));
      this.skyline.push({ u: cursor, w, h, cols, rows, litMask });
      cursor += w * rng.range(0.86, 1.08);
    }

    this.mountainHeights = Array.from({ length: 32 }, (_, idx) => ({
      leftMid: 2.2 + Math.abs(Math.sin(idx * 1.15)) * 6.8 + rng.range(0, 2.2),
      leftFar: 5.5 + Math.abs(Math.cos(idx * 0.72)) * 9.5,
      rightMid: 2.2 + Math.abs(Math.cos(idx * 1.05)) * 6.8 + rng.range(0, 2.2),
      rightFar: 5.5 + Math.abs(Math.sin(idx * 0.8)) * 9.5,
    }));

    this.weatherMotes = Array.from({ length: 36 }, () => ({
      u: rng.range(0, 1),
      v: rng.range(0, 1),
      speed: rng.range(0.18, 0.62),
      drift: rng.range(-0.16, 0.16),
      size: rng.range(1.6, 3.6),
      phase: rng.range(0, Math.PI * 2),
    }));

    this.speedLines = Array.from({ length: 20 }, () => ({
      angle: rng.range(0, Math.PI * 2),
      offset: rng.range(0, 1),
      len: rng.range(0.12, 0.25),
    }));
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
  }

  setQuality(qualityId) {
    this.quality = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.high;
    this.resize(this.width, this.height);
  }

  resize(cssWidth, cssHeight) {
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr);
    this.width = Math.max(1, Math.floor(cssWidth));
    this.height = Math.max(1, Math.floor(cssHeight));
    this.dpr = dpr;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this._gradCache.key = '';
  }

  _getGlowSprite(color) {
    let sprite = this._glowCache.get(color);
    if (sprite) return sprite;
    if (this._glowCache.size >= 24) {
      // Evict oldest sprite to bound memory strictly
      const firstKey = this._glowCache.keys().next().value;
      this._glowCache.delete(firstKey);
    }
    const size = 64;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    const half = size * 0.5;
    const grad = octx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, color);
    grad.addColorStop(0.62, hexToRgba(color, 0.32));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, size, size);
    this._glowCache.set(color, off);
    return off;
  }

  _drawGlow(ctx, x, y, radius, color, alpha = 1) {
    if (radius < 1) return;
    const sprite = this._getGlowSprite(color);
    const prev = ctx.globalAlpha;
    if (alpha !== 1) ctx.globalAlpha = prev * alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    if (alpha !== 1) ctx.globalAlpha = prev;
  }

  _resolveBiome(biomeState) {
    const a = biomeState.current;
    const b = biomeState.next || a;
    const qT = Math.round((biomeState.blend || 0) * 20) / 20;
    const key = `${a.id}|${b.id}|${qT}`;
    if (this._biomeCache.key === key && this._biomeCache.biome) {
      return this._biomeCache.biome;
    }
    const resolved =
      qT <= 0.001 || a === b
        ? a
        : {
            ...a,
            skyTop: lerpHex(a.skyTop, b.skyTop, qT),
            skyMid: lerpHex(a.skyMid, b.skyMid, qT),
            skyHorizon: lerpHex(a.skyHorizon, b.skyHorizon, qT),
            sunTop: lerpHex(a.sunTop, b.sunTop, qT),
            sunBottom: lerpHex(a.sunBottom, b.sunBottom, qT),
            deckNear: lerpHex(a.deckNear, b.deckNear, qT),
            deckFar: lerpHex(a.deckFar, b.deckFar, qT),
            gridColor: lerpHex(a.gridColor, b.gridColor, qT),
            railColor: lerpHex(a.railColor, b.railColor, qT),
            cityGlow: lerpHex(a.cityGlow, b.cityGlow, qT),
            terrainFill: lerpHex(a.terrainFill, b.terrainFill, qT),
            terrainStroke: lerpHex(a.terrainStroke, b.terrainStroke, qT),
            archColor: lerpHex(a.archColor, b.archColor, qT),
            fogColor: lerpHex(a.fogColor, b.fogColor, qT),
          };
    this._biomeCache.key = key;
    this._biomeCache.biome = resolved;
    return resolved;
  }

  _ensureBackdropGradients(ctx, view, biome) {
    const key = `${view.w}x${view.h}|${Math.round(view.horizonY)}|${this._biomeCache.key}`;
    if (this._gradCache.key === key) return this._gradCache;

    const { w, h, cx, horizonY } = view;
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
    sky.addColorStop(0, biome.skyTop);
    sky.addColorStop(0.56, biome.skyMid);
    sky.addColorStop(1, biome.skyHorizon);

    const ground = ctx.createLinearGradient(0, horizonY, 0, h);
    ground.addColorStop(0, biome.fogColor);
    ground.addColorStop(0.34, biome.deckNear);
    ground.addColorStop(1, '#020108');

    const radius = Math.min(w, h) * 0.175;
    const sunY = horizonY - radius * 0.22;
    const sunDisc = ctx.createLinearGradient(cx, sunY - radius, cx, sunY + radius);
    sunDisc.addColorStop(0, biome.sunTop);
    sunDisc.addColorStop(1, biome.sunBottom);

    const horizonLine = ctx.createLinearGradient(0, horizonY, w, horizonY);
    horizonLine.addColorStop(0, 'rgba(0,0,0,0)');
    horizonLine.addColorStop(0.2, biome.cityGlow);
    horizonLine.addColorStop(0.5, '#ffffff');
    horizonLine.addColorStop(0.8, biome.railColor);
    horizonLine.addColorStop(1, 'rgba(0,0,0,0)');

    const deck = ctx.createLinearGradient(0, horizonY, 0, h);
    deck.addColorStop(0, biome.deckFar);
    deck.addColorStop(0.3, biome.deckNear);
    deck.addColorStop(1, '#04020c');

    const sheen = ctx.createLinearGradient(0, horizonY, 0, h);
    sheen.addColorStop(0, hexToRgba(biome.sunBottom, 0.24));
    sheen.addColorStop(0.45, hexToRgba(biome.cityGlow, 0.08));
    sheen.addColorStop(1, 'rgba(0,0,0,0)');

    this._gradCache = { key, sky, ground, sunDisc, horizonLine, deck, sheen, sunY, sunRadius: radius };
    return this._gradCache;
  }

  _makeProjection(engine, frameDt = 1 / 60) {
    const w = this.width;
    const h = this.height;
    const isPortrait = h > w * 1.05;
    const cx = w * 0.5;
    const isTitle = engine.state === 'title';
    const horizonY = h * (isTitle ? (isPortrait ? 0.33 : 0.34) : (isPortrait ? 0.41 : 0.43));

    const p = engine.player;
    const motionScale = this.reducedMotion ? 0.12 : 1.0;

    const targetCamX = isTitle ? p.x * 0.32 : p.x * 0.44;
    const targetCamY = isTitle ? (isPortrait ? 2.65 : 1.78) : (3.55 + p.y * 0.34);
    const targetRoll = clamp(-p.vx * 0.0085, -0.095, 0.095) * motionScale;
    const boostFov = (p.hyperSurgeTimer > 0 ? 0.15 : 0) + (p.boostTimer > 0 ? 0.08 : 0);
    const speedT = clamp((engine.speed - PHYSICS.baseSpeed) / (PHYSICS.maxSpeed - PHYSICS.baseSpeed), 0, 1.2);
    const targetFov = 1.0 + boostFov + speedT * 0.34;

    // Frame-rate independent smoothing (same feel at 30, 60, 90 or 144 Hz; AUDIT B8).
    const camK = 1 - Math.exp(-9.05 * frameDt);
    const fovK = 1 - Math.exp(-6.3 * frameDt);
    this._camX += (targetCamX - this._camX) * camK;
    this._camY += (targetCamY - this._camY) * camK;
    this._camRoll += (targetRoll - this._camRoll) * camK;
    this._fov += (targetFov - this._fov) * fovK;

    const shakeMag = engine.shakeIntensity * 14 * motionScale;
    const shakeX = shakeMag > 0.1 ? Math.sin(engine.time * 67) * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? Math.cos(engine.time * 53) * shakeMag * 0.7 : 0;

    const camZ = isTitle ? -6.4 : -8.4;
    const baseFocal = Math.min(w * (isPortrait ? 1.12 : 0.74), h * 0.94);
    const focal = baseFocal / this._fov;
    const cosR = Math.cos(this._camRoll);
    const sinR = Math.sin(this._camRoll);
    const camX = this._camX;
    const camY = this._camY;

    // World entities are drawn where they were between the last two ticks
    // (interpolation); things attached to the player use projectLocal.
    const zShift = engine.renderZShift || 0;
    const projectLocal = (wx, wy, wz) => {
      const rz = wz - camZ;
      if (rz <= 0.45) return null;
      const scale = focal / rz;
      const rx = (wx - camX) * scale;
      const ry = (camY - wy) * scale;
      return {
        x: cx + rx * cosR - ry * sinR + shakeX,
        y: horizonY + rx * sinR + ry * cosR + shakeY,
        scale,
        rz,
      };
    };
    const project = (wx, wy, wz) => {
      const rz = wz + zShift - camZ;
      if (rz <= 0.45) return null;
      const scale = focal / rz;
      const rx = (wx - camX) * scale;
      const ry = (camY - wy) * scale;
      return {
        x: cx + rx * cosR - ry * sinR + shakeX,
        y: horizonY + rx * sinR + ry * cosR + shakeY,
        scale,
        rz,
      };
    };

    const farZ = engine.viewZ || PHYSICS.spawnZ;
    return { w, h, cx, horizonY, project, projectLocal, isPortrait, camX, farZ };
  }

  render(engine, frameDt = 1 / 60) {
    const ctx = this.ctx;
    if (engine.gravityFlipped && engine.state === 'playing') ctx.setTransform(-this.dpr, 0, 0, -this.dpr, this.canvas.width, this.canvas.height);
    else ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const view = this._makeProjection(engine, frameDt);
    const biome = this._resolveBiome(engine.biomeState);
    const grads = this._ensureBackdropGradients(ctx, view, biome);
    const dist = engine.state === 'title' ? engine.demoDistance : engine.distance;

    // 1. Sky, stars, horizon sun, biome silhouettes (cached gradients!)
    this._drawSky(ctx, view, biome, grads, engine.time);
    this._drawHorizonSun(ctx, view, biome, grads, engine.time);
    this._drawHorizonSilhouettes(ctx, view, biome, grads, dist);

    // 2. Flanking 3D biome terrain
    if (this.quality.mountains) {
      this._draw3DBiomeTerrain(ctx, view, biome, dist, engine.time);
    }

    // 3. Perspective neon highway deck + batched grid + 2-pass neon rails
    this._drawTrack(ctx, view, biome, grads, dist, engine.time);

    // 4. Floor entities (chasms, boost pads, rearrange telegraphs, glide rails)
    for (let i = 0; i < engine.obstacles.length; i++) {
      const obs = engine.obstacles[i];
      if (obs.z <= -6 || obs.z >= view.farZ) continue;
      if (obs.kind === 'gap' || ((obs.kind === 'crater' || obs.kind === 'crumble') && obs.slammed)) {
        this._drawGap(ctx, view, obs, engine.time);
      } else if (obs.kind === 'boostPad') {
        this._drawBoostPad(ctx, view, obs, engine.time);
      } else if (
        (obs.moveType === 'rearrange' || obs.moveType === 'hand') &&
        obs.rearrangeProgress > 0 &&
        obs.rearrangeProgress < 1 &&
        obs.z > 2
      ) {
        this._drawRearrangeTelegraph(ctx, view, obs, engine.time);
      } else if (obs.moveType === 'glide' && obs.z > 0) {
        this._drawGlideRail(ctx, view, obs);
      }
    }

    // 5. Depth-sorted 3D entities (reusing pre-allocated queue array!)
    const queue = this._renderQueue;
    queue.length = 0;

    if (this.quality.arches) {
      const archSpacing = 34;
      const archOffset = dist % archSpacing;
      for (let z = archSpacing - archOffset; z < view.farZ; z += archSpacing) {
        if (z > -4) queue.push({ z, kind: 0, ref: z });
      }
    }

    for (let i = 0; i < engine.obstacles.length; i++) {
      const obs = engine.obstacles[i];
      if (obs.kind !== 'gap' && obs.kind !== 'boostPad' && !obs.shattered && obs.z > -7 && obs.z < view.farZ) {
        queue.push({ z: obs.z, kind: 1, ref: obs });
      }
    }
    for (let i = 0; i < engine.collectibles.length; i++) {
      const item = engine.collectibles[i];
      if (!item.collected && item.z > -5 && item.z < view.farZ) {
        queue.push({ z: item.z, kind: 2, ref: item });
      }
    }
    for (let i = 0; i < engine.phantomHands.length; i++) {
      const hand = engine.phantomHands[i];
      if (hand.alpha > 0.02 && hand.anchorZ > 2 && hand.anchorZ < view.farZ) {
        queue.push({ z: hand.anchorZ - 0.6, kind: 3, ref: hand });
      }
    }
    if (engine.state !== 'gameover') {
      queue.push({ z: 0, kind: 4, ref: engine.player });
    }

    queue.sort((a, b) => b.z - a.z);

    for (let i = 0; i < queue.length; i++) {
      const entry = queue[i];
      if (entry.kind === 0) {
        this._drawHighwayArch(ctx, view, entry.ref, biome, engine.time);
      } else if (entry.kind === 1) {
        this._drawObstacle(ctx, view, entry.ref, engine);
      } else if (entry.kind === 2) {
        this._drawCollectible(ctx, view, entry.ref, engine);
      } else if (entry.kind === 3) {
        this._drawPhantomHand(ctx, view, entry.ref, engine.time);
      } else {
        this._drawTrail(ctx, view, engine);
        this._drawPlayerCraft(ctx, view, engine);
      }
    }

    // 6. Weather, particles, speedlines, popups, lightweight flash
    if (this.quality.weather) {
      this._drawWeather(ctx, view, biome, engine.time);
    }
    this._drawParticles(ctx, view, engine.particles);
    this._drawSpeedLines(ctx, view, engine);
    this._drawPopups(ctx, view, engine.popups);
    this._drawPostFX(ctx, view, engine);
  }

  _drawSky(ctx, view, biome, grads, time) {
    const { w, h, horizonY } = view;
    ctx.fillStyle = grads.sky;
    ctx.fillRect(0, 0, w, horizonY + 40);

    if (biome.terrain === 'snow') {
      ctx.fillStyle = 'rgba(114, 239, 221, 0.13)';
      ctx.beginPath();
      ctx.moveTo(0, horizonY * 0.28);
      for (let x = 0; x <= w; x += w / 6) {
        ctx.lineTo(x, horizonY * 0.34 + Math.sin(x * 0.008 + time * 0.9) * 22);
      }
      ctx.lineTo(w, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = grads.ground;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Batched starfield (2 fills instead of 115 per-star fillStyle allocations!)
    const a0 = 0.55 + 0.35 * Math.sin(time * 2.2);
    const a1 = 0.55 + 0.35 * Math.cos(time * 1.9);
    ctx.fillStyle = `rgba(220,242,255,${a0.toFixed(2)})`;
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      if (s.group === 0) ctx.fillRect(s.u * w, s.v * h, s.size, s.size);
    }
    ctx.fillStyle = `rgba(220,242,255,${a1.toFixed(2)})`;
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      if (s.group === 1) ctx.fillRect(s.u * w, s.v * h, s.size, s.size);
    }
  }

  _drawHorizonSun(ctx, view, biome, grads, time) {
    const { w, cx, horizonY } = view;
    const radius = grads.sunRadius;
    const sunY = grads.sunY;

    // Fast cached sprite corona instead of per-frame createRadialGradient!
    this._drawGlow(ctx, cx, sunY, radius * 2.25, biome.sunBottom, 0.52);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, horizonY);
    ctx.clip();

    if (biome.terrain === 'void') {
      ctx.fillStyle = '#02040a';
      ctx.beginPath();
      ctx.arc(cx, sunY, radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#39ff14';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(cx, sunY, radius * 1.48, radius * 0.28, -0.18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.fillStyle = grads.sunDisc;
    ctx.beginPath();
    ctx.arc(cx, sunY, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = biome.skyMid;
    const stripeCount = 6;
    const drift = (time * 0.22) % 1;
    for (let i = 0; i < stripeCount; i++) {
      const t = (i + drift) / stripeCount;
      const y = sunY - radius * 0.1 + radius * (t * 1.05);
      const stripeH = 1.6 + t * 6.0;
      ctx.fillRect(cx - radius - 2, y, radius * 2 + 4, stripeH);
    }
    ctx.restore();
  }

  _drawHorizonSilhouettes(ctx, view, biome, grads, dist) {
    const { w, h, horizonY } = view;
    const parallax = (dist * 0.0004) % 1;

    if (biome.terrain === 'desert') {
      const pyramids = [
        [0.14, 0.18, 0.14],
        [0.28, 0.12, 0.09],
        [0.74, 0.16, 0.125],
        [0.88, 0.13, 0.095],
      ];
      ctx.fillStyle = '#240c05';
      ctx.strokeStyle = hexToRgba(biome.cityGlow, 0.7);
      ctx.lineWidth = 1.4;
      for (let i = 0; i < pyramids.length; i++) {
        const [u, base, peak] = pyramids[i];
        const px = u * w, bw = base * w, ph = peak * h;
        ctx.beginPath();
        ctx.moveTo(px - bw * 0.5, horizonY);
        ctx.lineTo(px, horizonY - ph);
        ctx.lineTo(px + bw * 0.5, horizonY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (biome.terrain === 'snow' || biome.terrain === 'lava') {
      ctx.fillStyle = biome.terrain === 'snow' ? '#0b1e36' : '#210407';
      ctx.strokeStyle = hexToRgba(biome.terrainStroke, 0.65);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      const peaks = 14;
      for (let i = 0; i <= peaks; i++) {
        const x = (i / peaks) * w;
        const amp = Math.abs(i / peaks - 0.5) < 0.16 ? 0.035 : 0.12;
        ctx.lineTo(x, horizonY - Math.abs(Math.sin(i * 2.1 + 0.8)) * h * amp);
      }
      ctx.lineTo(w, horizonY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = biome.terrainFill;
      ctx.strokeStyle = hexToRgba(biome.cityGlow, 0.45);
      ctx.lineWidth = 1;
      for (let i = 0; i < this.skyline.length; i++) {
        const b = this.skyline[i];
        const x = ((b.u - parallax + 1) % 1.1 - 0.05) * w;
        const bw = b.w * w;
        const bh = b.h * h;
        const by = horizonY - bh;
        ctx.fillRect(x, by, bw, bh + 1);
        ctx.strokeRect(x, by, bw, bh + 1);
      }

      if (this.quality.id !== 'eco') {
        ctx.fillStyle = hexToRgba(biome.railColor, 0.3);
        for (let i = 0; i < this.skyline.length; i++) {
          const b = this.skyline[i];
          const x = ((b.u - parallax + 1) % 1.1 - 0.05) * w;
          const bw = b.w * w, bh = b.h * h, by = horizonY - bh;
          const padX = bw * 0.18, padY = bh * 0.14;
          const cellW = (bw - padX * 2) / b.cols;
          const cellH = (bh - padY * 2) / b.rows;
          for (let r = 0; r < b.rows; r++) {
            for (let c = 0; c < b.cols; c++) {
              if (b.litMask[r * b.cols + c]) {
                ctx.fillRect(x + padX + c * cellW + 1, by + padY + r * cellH + 1, Math.max(1.5, cellW - 3), Math.max(1.5, cellH - 3));
              }
            }
          }
        }
      }
    }

    ctx.strokeStyle = grads.horizonLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();
  }

  _draw3DBiomeTerrain(ctx, view, biome, dist, time) {
    const { project } = view;
    const stepZ = 16;
    const scroll = dist;
    const baseIdx = Math.floor(scroll / stepZ);
    const subOffset = scroll % stepZ;
    const count = 8;

    const strokeBase = biome.terrain === 'snow' ? '#e6fcff' : biome.terrainStroke;
    ctx.lineWidth = biome.terrain === 'ocean' ? 1.4 : 1.1;

    for (const side of [-1, 1]) {
      const innerX = side * (TRACK_HALF_WIDTH + 2.2);
      const midX = side * (TRACK_HALF_WIDTH + 9.5);
      const farX = side * (TRACK_HALF_WIDTH + 20.0);

      for (let i = count - 1; i >= 0; i--) {
        const z0 = (i + 1) * stepZ - subOffset;
        const z1 = i * stepZ - subOffset;
        if (z0 < 1 || z1 > view.farZ) continue;

        const h0 = this.mountainHeights[(baseIdx + i + 1) % this.mountainHeights.length];
        const h1 = this.mountainHeights[(baseIdx + i) % this.mountainHeights.length];

        let ym0 = side < 0 ? h0.leftMid : h0.rightMid;
        let ym1 = side < 0 ? h1.leftMid : h1.rightMid;
        let yf0 = side < 0 ? h0.leftFar : h0.rightFar;
        let yf1 = side < 0 ? h1.leftFar : h1.rightFar;

        if (biome.terrain === 'ocean') {
          ym0 = 0.65 + Math.sin(time * 3.4 + (baseIdx + i + 1) * 0.9) * 0.75;
          ym1 = 0.65 + Math.sin(time * 3.4 + (baseIdx + i) * 0.9) * 0.75;
          yf0 = 1.2 + Math.cos(time * 2.8 + (baseIdx + i + 1) * 0.7) * 0.9;
          yf1 = 1.2 + Math.cos(time * 2.8 + (baseIdx + i) * 0.7) * 0.9;
        } else if (biome.terrain === 'desert') {
          ym0 *= 0.45; ym1 *= 0.45; yf0 *= 0.55; yf1 *= 0.55;
        } else if (biome.terrain === 'lava') {
          const l0 = project(innerX, -0.1, z0);
          const l1 = project(innerX, -0.1, z1);
          const l2 = project(side * (TRACK_HALF_WIDTH + 5.8), -0.1, z1);
          const l3 = project(side * (TRACK_HALF_WIDTH + 5.8), -0.1, z0);
          if (l0 && l1 && l2 && l3) {
            ctx.fillStyle = hexToRgba('#ff4800', 0.48 * clamp(1 - z1 / view.farZ, 0.1, 0.75));
            ctx.beginPath();
            ctx.moveTo(l0.x, l0.y); ctx.lineTo(l3.x, l3.y); ctx.lineTo(l2.x, l2.y); ctx.lineTo(l1.x, l1.y);
            ctx.closePath();
            ctx.fill();
          }
        }

        const a0 = project(innerX, 0, z0);
        const a1 = project(innerX, 0, z1);
        const m0 = project(midX, ym0, z0);
        const m1 = project(midX, ym1, z1);
        const f0 = project(farX, yf0, z0);
        const f1 = project(farX, yf1, z1);
        if (!a0 || !a1 || !m0 || !m1 || !f0 || !f1) continue;

        const fade = clamp(1 - z1 / view.farZ, 0.08, 0.75);

        ctx.fillStyle = hexToRgba(biome.terrainFill, fade * 0.95);
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y);
        ctx.lineTo(m0.x, m0.y);
        ctx.lineTo(f0.x, f0.y);
        ctx.lineTo(f1.x, f1.y);
        ctx.lineTo(m1.x, m1.y);
        ctx.lineTo(a1.x, a1.y);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = hexToRgba(strokeBase, fade * 0.76);
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y); ctx.lineTo(m0.x, m0.y); ctx.lineTo(f0.x, f0.y);
        ctx.moveTo(m0.x, m0.y); ctx.lineTo(m1.x, m1.y);
        ctx.moveTo(a0.x, a0.y); ctx.lineTo(m1.x, m1.y);
        ctx.stroke();

        if (biome.terrain === 'jungle' && i % 2 === 0) {
          const tx = side * (TRACK_HALF_WIDTH + 3.2);
          const tb = project(tx, 0, z1);
          const tt = project(tx, 5.2, z1);
          const tl = project(tx - side * 2.2, 4.2, z1);
          const tr = project(tx + side * 1.8, 4.6, z1);
          if (tb && tt && tl && tr) {
            ctx.strokeStyle = hexToRgba('#39ff14', fade * 0.85);
            ctx.beginPath();
            ctx.moveTo(tb.x, tb.y); ctx.lineTo(tt.x, tt.y); ctx.lineTo(tl.x, tl.y);
            ctx.moveTo(tt.x, tt.y); ctx.lineTo(tr.x, tr.y);
            ctx.stroke();
          }
        }
      }
    }
  }

  _drawTrack(ctx, view, biome, grads, dist, time) {
    const { project } = view;
    const nearZ = -5.5;
    const farZ = view.farZ;

    const fl = project(-TRACK_HALF_WIDTH, 0, farZ);
    const fr = project(TRACK_HALF_WIDTH, 0, farZ);
    const nl = project(-TRACK_HALF_WIDTH, 0, nearZ);
    const nr = project(TRACK_HALF_WIDTH, 0, nearZ);
    if (!fl || !fr || !nl || !nr) return;

    ctx.fillStyle = grads.deck;
    ctx.beginPath();
    ctx.moveTo(fl.x, fl.y);
    ctx.lineTo(fr.x, fr.y);
    ctx.lineTo(nr.x, nr.y);
    ctx.lineTo(nl.x, nl.y);
    ctx.closePath();
    ctx.fill();

    if (this.quality.reflections) {
      const fMidL = project(-1.4, 0, farZ);
      const fMidR = project(1.4, 0, farZ);
      const nMidL = project(-1.7, 0, nearZ);
      const nMidR = project(1.7, 0, nearZ);
      if (fMidL && fMidR && nMidL && nMidR) {
        ctx.fillStyle = grads.sheen;
        ctx.beginPath();
        ctx.moveTo(fMidL.x, fMidL.y);
        ctx.lineTo(fMidR.x, fMidR.y);
        ctx.lineTo(nMidR.x, nMidR.y);
        ctx.lineTo(nMidL.x, nMidL.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Batched horizontal grid lines in 2 depth bands (2 stroke calls instead of 30!)
    const spacing = 6.2;
    const scrollOffset = dist % spacing;
    ctx.lineWidth = 1.2;

    ctx.strokeStyle = hexToRgba(biome.gridColor, 0.34);
    ctx.beginPath();
    for (let z = spacing - scrollOffset; z < 56; z += spacing) {
      const a = project(-TRACK_HALF_WIDTH, 0, z);
      const b = project(TRACK_HALF_WIDTH, 0, z);
      if (a && b) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();

    ctx.strokeStyle = hexToRgba(biome.gridColor, 0.16);
    ctx.beginPath();
    for (let z = Math.max(56, spacing - scrollOffset); z < farZ; z += spacing) {
      const a = project(-TRACK_HALF_WIDTH, 0, z);
      const b = project(TRACK_HALF_WIDTH, 0, z);
      if (a && b) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();

    // Lane divider lines
    const dividers = [-LANE_WIDTH * 0.5, LANE_WIDTH * 0.5];
    ctx.strokeStyle = hexToRgba(biome.railColor, 0.44);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const pFar = project(dividers[i], 0, farZ);
      const pNear = project(dividers[i], 0, nearZ);
      if (pFar && pNear) {
        ctx.moveTo(pFar.x, pFar.y);
        ctx.lineTo(pNear.x, pNear.y);
      }
    }
    ctx.stroke();

    // Fast 2-pass neon curb rails (ZERO shadowBlur GPU stall!)
    ctx.strokeStyle = hexToRgba(biome.railColor, 0.26);
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(fl.x, fl.y); ctx.lineTo(nl.x, nl.y);
    ctx.moveTo(fr.x, fr.y); ctx.lineTo(nr.x, nr.y);
    ctx.stroke();

    ctx.strokeStyle = biome.railColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(fl.x, fl.y); ctx.lineTo(nl.x, nl.y);
    ctx.moveTo(fr.x, fr.y); ctx.lineTo(nr.x, nr.y);
    ctx.stroke();

    // Roadside speed pylons (batched per side!)
    const pylonSpacing = 20;
    const pylonOffset = dist % pylonSpacing;
    ctx.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      const px = side * (TRACK_HALF_WIDTH + 1.45);
      ctx.strokeStyle = hexToRgba(side < 0 ? biome.railColor : biome.cityGlow, 0.58);
      ctx.beginPath();
      for (let z = pylonSpacing - pylonOffset; z < farZ; z += pylonSpacing) {
        const base = project(px, 0, z);
        const top = project(px, 3.4, z);
        if (base && top) {
          ctx.moveTo(base.x, base.y);
          ctx.lineTo(top.x, top.y);
        }
      }
      ctx.stroke();
    }
  }

  _drawHighwayArch(ctx, view, z, biome, time) {
    const { project } = view;
    const halfSpan = TRACK_HALF_WIDTH + 1.05;
    const lb = project(-halfSpan, 0, z);
    const lt = project(-halfSpan, 4.6, z);
    const lc = project(-halfSpan * 0.52, 6.1, z);
    const rc = project(halfSpan * 0.52, 6.1, z);
    const rt = project(halfSpan, 4.6, z);
    const rb = project(halfSpan, 0, z);
    if (!lb || !lt || !lc || !rc || !rt || !rb) return;

    const fade = clamp(1 - z / view.farZ, 0.08, 0.6);
    ctx.strokeStyle = hexToRgba(biome.archColor || biome.railColor, fade);
    ctx.lineWidth = Math.max(1.2, lb.scale * 0.1);
    ctx.beginPath();
    ctx.moveTo(lb.x, lb.y);
    ctx.lineTo(lt.x, lt.y);
    ctx.lineTo(lc.x, lc.y);
    ctx.lineTo(rc.x, rc.y);
    ctx.lineTo(rt.x, rt.y);
    ctx.lineTo(rb.x, rb.y);
    ctx.stroke();
  }

  _drawGlideRail(ctx, view, obs) {
    const { project } = view;
    const left = project(obs.baseX - obs.glideAmp - 0.6, 0.04, obs.z);
    const right = project(obs.baseX + obs.glideAmp + 0.6, 0.04, obs.z);
    if (!left || !right) return;
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.72)';
    ctx.lineWidth = Math.max(1.8, left.scale * 0.08);
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.stroke();
  }

  _drawRearrangeTelegraph(ctx, view, obs, time) {
    const { project } = view;
    const hw = obs.width * 0.5;
    const hd = obs.depth * 0.5;
    const p1 = project(obs.targetX - hw, 0.05, obs.z + hd);
    const p2 = project(obs.targetX + hw, 0.05, obs.z + hd);
    const p3 = project(obs.targetX + hw, 0.05, obs.z - hd);
    const p4 = project(obs.targetX - hw, 0.05, obs.z - hd);
    const from = project(obs.x, 0.25, obs.z);
    const to = project(obs.targetX, 0.25, obs.z);
    if (!p1 || !p2 || !p3 || !p4 || !from || !to) return;

    const color = obs.moveType === 'hand' ? '#c77dff' : '#ffe066';
    const pulse = 0.55 + 0.4 * Math.sin(time * 18);
    ctx.strokeStyle = hexToRgba(color, pulse);
    ctx.fillStyle = hexToRgba(color, 0.16);
    ctx.lineWidth = Math.max(1.6, p3.scale * 0.07);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  _drawPhantomHand(ctx, view, hand, time) {
    const { project } = view;
    if (!hand.targets || hand.targets.length === 0) return;

    const z = hand.anchorZ;
    const descLift = (1 - Math.sin(clamp(hand.progress, 0, 1) * Math.PI)) * 1.4;
    const palmX = hand.x;
    const palmY = (hand.gripY || 3.8) + 2.3 + descLift;
    const wristX = palmX + hand.side * 1.6;
    const wristY = palmY + 4.4;

    const palm = project(palmX, palmY, z);
    const wrist = project(wristX, wristY, z + 1.2);
    const palmL = project(palmX - 1.55, palmY - 0.55, z);
    const palmR = project(palmX + 1.55, palmY - 0.55, z);
    const wristL = project(wristX - 1.15, wristY, z + 1.2);
    const wristR = project(wristX + 1.15, wristY, z + 1.2);
    if (!palm || !wrist || !palmL || !palmR || !wristL || !wristR) return;

    ctx.save();
    ctx.globalAlpha = clamp(hand.alpha, 0, 0.94);

    // Fast sprite aura instead of per-frame RadialGradient!
    this._drawGlow(ctx, palm.x, palm.y, Math.max(36, palm.scale * 3.6), '#c77dff', 0.6);

    ctx.fillStyle = 'rgba(145, 58, 240, 0.36)';
    ctx.strokeStyle = 'rgba(224, 170, 255, 0.78)';
    ctx.lineWidth = Math.max(1.5, palm.scale * 0.065);
    ctx.beginPath();
    ctx.moveTo(palmL.x, palmL.y);
    ctx.lineTo(wristL.x, wristL.y);
    ctx.lineTo(wristR.x, wristR.y);
    ctx.lineTo(palmR.x, palmR.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const palmBotR = project(palmX + 1.35, palmY - 1.5, z - 0.2);
    const palmBotL = project(palmX - 1.35, palmY - 1.5, z - 0.2);
    if (palmBotR && palmBotL) {
      ctx.fillStyle = 'rgba(125, 42, 232, 0.45)';
      ctx.strokeStyle = '#e0aaff';
      ctx.beginPath();
      ctx.moveTo(palmL.x, palmL.y);
      ctx.lineTo(palmR.x, palmR.y);
      ctx.lineTo(palmBotR.x, palmBotR.y);
      ctx.lineTo(palmBotL.x, palmBotL.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const fingerSpecs = [
      [-1.65, -0.9, -2.25, -2.15],
      [-1.15, -1.45, -1.45, -3.2],
      [-0.35, -1.5, -0.45, -3.45],
      [0.45, -1.5, 0.55, -3.35],
      [1.2, -1.4, 1.55, -2.95],
    ];
    const gripCurl = Math.sin(clamp(hand.progress, 0, 1) * Math.PI) * 0.35;

    for (let i = 0; i < fingerSpecs.length; i++) {
      const [ox, oy, rx, ry] = fingerSpecs[i];
      const sway = Math.sin(time * 5 + i * 0.9) * 0.1;
      const knuckle = project(palmX + ox, palmY + oy, z - 0.15);
      const mid = project(palmX + (ox + rx) * 0.52 + sway, palmY + (oy + ry) * 0.54, z - 0.35);
      const tip = project(palmX + rx * (1 - gripCurl) + sway, palmY + ry + gripCurl * 0.4, z - 0.45);
      if (!knuckle || !mid || !tip) continue;

      ctx.strokeStyle = '#e0aaff';
      ctx.lineWidth = Math.max(2.2, palm.scale * 0.14);
      ctx.beginPath();
      ctx.moveTo(knuckle.x, knuckle.y);
      ctx.lineTo(mid.x, mid.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();

      ctx.fillStyle = '#00f5ff';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, Math.max(2.2, palm.scale * 0.11), 0, Math.PI * 2);
      ctx.fill();

      const targetObs = hand.targets[i % hand.targets.length];
      const tPos = project(targetObs.x, targetObs.y, targetObs.z);
      if (tPos) {
        ctx.strokeStyle = 'rgba(0, 245, 255, 0.7)';
        ctx.lineWidth = Math.max(1.2, palm.scale * 0.045);
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(tPos.x, tPos.y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  _drawBoostPad(ctx, view, obs, time) {
    const { project } = view;
    const hw = obs.width * 0.5;
    const hd = obs.depth * 0.5;
    const p1 = project(obs.x - hw, 0.03, obs.z + hd);
    const p2 = project(obs.x + hw, 0.03, obs.z + hd);
    const p3 = project(obs.x + hw, 0.03, obs.z - hd);
    const p4 = project(obs.x - hw, 0.03, obs.z - hd);
    if (!p1 || !p2 || !p3 || !p4) return;

    ctx.fillStyle = 'rgba(0, 245, 255, 0.24)';
    ctx.strokeStyle = '#39ff14';
    ctx.lineWidth = Math.max(1.5, p3.scale * 0.07);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const cycle = (time * 3.2 + i / 3) % 1;
      const cz = obs.z - hd * 0.8 + cycle * obs.depth * 0.8;
      const tip = project(obs.x, 0.06, cz + 0.75);
      const left = project(obs.x - hw * 0.65, 0.06, cz - 0.35);
      const right = project(obs.x + hw * 0.65, 0.06, cz - 0.35);
      if (!tip || !left || !right) continue;
      ctx.strokeStyle = i % 2 === 0 ? '#39ff14' : '#ffffff';
      ctx.lineWidth = Math.max(1.6, tip.scale * 0.085);
      ctx.beginPath();
      ctx.moveTo(left.x, left.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(right.x, right.y);
      ctx.stroke();
    }
  }

  _drawGap(ctx, view, obs, time) {
    const { project } = view;
    const hw = obs.width * 0.5;
    const hd = obs.depth * 0.5;
    const zNear = obs.z - hd;
    const zFar = obs.z + hd;
    const p1 = project(obs.x - hw, 0, zFar);
    const p2 = project(obs.x + hw, 0, zFar);
    const p3 = project(obs.x + hw, 0, zNear);
    const p4 = project(obs.x - hw, 0, zNear);
    if (!p1 || !p2 || !p3 || !p4) return;

    ctx.fillStyle = '#020006';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();

    const pulse = 0.65 + 0.3 * Math.sin(time * 10);
    ctx.strokeStyle = hexToRgba('#ff2a5f', pulse);
    ctx.lineWidth = Math.max(1.8, p3.scale * 0.1);
    ctx.stroke();
  }

  _drawFloorReflection(ctx, view, x, z, width, color, intensity = 0.24) {
    if (!this.quality.reflections || z > 78) return;
    const { project } = view;
    const hw = width * 0.48;
    const a = project(x - hw, 0.01, z);
    const b = project(x + hw, 0.01, z);
    const c = project(x + hw * 1.12, 0.01, Math.max(-4.5, z - 3.2));
    const d = project(x - hw * 1.12, 0.01, Math.max(-4.5, z - 3.2));
    if (!a || !b || !c || !d) return;

    // Fast flat translucent reflection quad (zero createLinearGradient per obstacle!)
    ctx.fillStyle = hexToRgba(color, intensity * 0.6);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
  }

  _drawObstacle(ctx, view, obs, engine) {
    const fade = clamp(1 - (obs.z - 32) / (view.farZ - 32), 0.18, 1);
    const prevAlpha = ctx.globalAlpha;
    if (fade < 0.98) ctx.globalAlpha = fade;

    if (obs.hologram && Math.sin(engine.time * 29 + obs.id) < -0.2) ctx.globalAlpha *= 0.3;
    if (obs.kind === 'pillar') this._drawPillar(ctx, view, obs, engine.time);
    else if (obs.kind === 'barrier') this._drawBarrier(ctx, view, obs, engine.time);
    else if (obs.kind === 'beam') this._drawBeam(ctx, view, obs, engine.time);
    else if (obs.kind === 'phaseGate') this._drawPhaseGate(ctx, view, obs, engine);
    else if (obs.kind === 'drone') this._drawDrone(ctx, view, obs, engine.time);
    else this._drawLivingObstacle(ctx, view, obs, engine.time);

    ctx.globalAlpha = prevAlpha;
  }

  /** LITE fallback for the M5 obstacles: simple neon boxes in their signature colours. */
  _drawLivingObstacle(ctx, view, obs, time) {
    const lift = obs.yOffset || 0;
    let stroke = '#00f5ff';
    let height = obs.height;
    let bottom = obs.bottomY || 0;
    if (obs.kind === 'train') stroke = obs.oncoming ? '#ff2b55' : '#00e5ff';
    else if (obs.kind === 'ramp') {
      stroke = '#39ff14';
      height = obs.height * 0.5;
    } else if (obs.kind === 'car') {
      const blink = obs.rearrangeProgress > 0 && obs.rearrangeProgress < 0.42 && Math.floor(time * 6) % 2 === 0;
      stroke = blink ? '#ffe066' : '#ff9e00';
    } else if (obs.kind === 'swing') stroke = '#ff2bd6';
    else if (obs.kind === 'sweep') {
      stroke = '#c77dff';
      bottom = obs.high ? obs.bottomY : 0;
    } else if (obs.kind === 'finger' || obs.kind === 'pinch') stroke = '#c77dff';
    else if (obs.kind === 'popup') {
      if (!(obs.rise > 0)) return;
      stroke = '#ff5a1f';
      bottom = lift;
    } else return;
    this._drawBox3D(ctx, view, obs.x, bottom + (obs.kind === 'car' ? lift : 0), obs.z, obs.width, height, obs.depth, 'rgba(8, 14, 30, 0.92)', 'rgba(4, 8, 20, 0.92)', 'rgba(20, 30, 60, 0.9)', stroke);
  }

  _drawBox3D(ctx, view, x, bottomY, z, width, height, depth, fillFront, fillSide, fillTop, strokeColor) {
    const { project, camX } = view;
    const hw = width * 0.5;
    const hd = depth * 0.5;
    const topY = bottomY + height;

    const fbl = project(x - hw, bottomY, z - hd);
    const fbr = project(x + hw, bottomY, z - hd);
    const ftl = project(x - hw, topY, z - hd);
    const ftr = project(x + hw, topY, z - hd);
    const btl = project(x - hw, topY, z + hd);
    const btr = project(x + hw, topY, z + hd);
    if (!fbl || !fbr || !ftl || !ftr || !btl || !btr) return null;

    if (camX < x - hw * 0.18) {
      const bbl = project(x - hw, bottomY, z + hd);
      if (bbl) {
        ctx.fillStyle = fillSide;
        ctx.beginPath();
        ctx.moveTo(fbl.x, fbl.y); ctx.lineTo(bbl.x, bbl.y); ctx.lineTo(btl.x, btl.y); ctx.lineTo(ftl.x, ftl.y);
        ctx.closePath();
        ctx.fill();
      }
    } else if (camX > x + hw * 0.18) {
      const bbr = project(x + hw, bottomY, z + hd);
      if (bbr) {
        ctx.fillStyle = fillSide;
        ctx.beginPath();
        ctx.moveTo(fbr.x, fbr.y); ctx.lineTo(bbr.x, bbr.y); ctx.lineTo(btr.x, btr.y); ctx.lineTo(ftr.x, ftr.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.fillStyle = fillTop;
    ctx.beginPath();
    ctx.moveTo(ftl.x, ftl.y); ctx.lineTo(ftr.x, ftr.y); ctx.lineTo(btr.x, btr.y); ctx.lineTo(btl.x, btl.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = fillFront;
    ctx.beginPath();
    ctx.moveTo(fbl.x, fbl.y); ctx.lineTo(fbr.x, fbr.y); ctx.lineTo(ftr.x, ftr.y); ctx.lineTo(ftl.x, ftl.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.3, fbl.scale * 0.066);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ftl.x, ftl.y); ctx.lineTo(btl.x, btl.y); ctx.lineTo(btr.x, btr.y); ctx.lineTo(ftr.x, ftr.y);
    ctx.stroke();

    return { fbl, fbr, ftl, ftr };
  }

  _drawPillar(ctx, view, obs, time) {
    const spec = OBSTACLE_SPECS.pillar;
    const isFractured = false;
    const strokeCol = obs.moveType === 'hand' ? '#c77dff' : isFractured ? '#ffaa33' : spec.color;
    const lift = obs.yOffset || 0;

    this._drawFloorReflection(ctx, view, obs.x, obs.z, obs.width, strokeCol, 0.3);

    const box = this._drawBox3D(
      ctx, view, obs.x, lift, obs.z, obs.width, obs.height, obs.depth,
      isFractured ? 'rgba(65, 36, 10, 0.8)' : 'rgba(48, 7, 30, 0.95)',
      isFractured ? 'rgba(42, 22, 6, 0.8)' : 'rgba(28, 4, 20, 0.95)',
      isFractured ? 'rgba(120, 72, 18, 0.84)' : 'rgba(105, 18, 52, 0.9)',
      strokeCol
    );
    if (!box) return;

    const cx = (box.fbl.x + box.fbr.x) * 0.5;
    const h = box.fbl.y - box.ftl.y;
    const w = box.fbr.x - box.fbl.x;

    if (isFractured) {
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = Math.max(1.2, box.fbl.scale * 0.05);
      ctx.beginPath();
      ctx.moveTo(box.ftl.x + w * 0.22, box.ftl.y + h * 0.18);
      ctx.lineTo(cx + w * 0.1, box.ftl.y + h * 0.48);
      ctx.lineTo(box.fbl.x + w * 0.3, box.fbl.y - h * 0.18);
      ctx.stroke();
    } else {
      ctx.strokeStyle = spec.accent;
      ctx.lineWidth = Math.max(1.8, box.fbl.scale * 0.085);
      ctx.beginPath();
      ctx.moveTo(cx, box.ftl.y + h * 0.15);
      ctx.lineTo(cx, box.fbl.y - h * 0.15);
      ctx.stroke();

      ctx.fillStyle = '#fff0cc';
      const br = Math.max(2, box.fbl.scale * 0.1);
      ctx.fillRect(cx - br, box.ftl.y - br, br * 2, br * 2);
    }
  }

  _drawBarrier(ctx, view, obs, time) {
    const { project } = view;
    const spec = OBSTACLE_SPECS.barrier;
    const color = spec.color;
    this._drawFloorReflection(ctx, view, obs.x, obs.z, obs.width, color, 0.24);

    const hw = obs.width * 0.5;
    const bl = project(obs.x - hw, 0, obs.z);
    const br = project(obs.x + hw, 0, obs.z);
    const tl = project(obs.x - hw, obs.height, obs.z);
    const tr = project(obs.x + hw, obs.height, obs.z);
    if (!bl || !br || !tl || !tr) return;

    ctx.fillStyle = hexToRgba(color, 0.32);
    ctx.beginPath();
    ctx.moveTo(bl.x, bl.y); ctx.lineTo(br.x, br.y); ctx.lineTo(tr.x, tr.y); ctx.lineTo(tl.x, tl.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = Math.max(2.2, bl.scale * 0.1);
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y);
    ctx.stroke();

    const midY = (tl.y + bl.y) * 0.5;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, bl.scale * 0.075);
    ctx.beginPath();
    ctx.moveTo(tl.x, midY); ctx.lineTo(tr.x, midY);
    ctx.moveTo(bl.x, bl.y); ctx.lineTo(tl.x, tl.y);
    ctx.moveTo(br.x, br.y); ctx.lineTo(tr.x, tr.y);
    ctx.stroke();

    const cx = (tl.x + tr.x) * 0.5;
    const h = bl.y - tl.y;
    const cw = Math.max(4, (tr.x - tl.x) * 0.16);
    ctx.strokeStyle = '#fff5cc';
    ctx.lineWidth = Math.max(1.6, bl.scale * 0.07);
    ctx.beginPath();
    for (const off of [-1.4, 0, 1.4]) {
      const ox = off * cw * 1.6;
      ctx.moveTo(cx + ox - cw, midY + h * 0.15);
      ctx.lineTo(cx + ox, midY - h * 0.2);
      ctx.lineTo(cx + ox + cw, midY + h * 0.15);
    }
    ctx.stroke();
  }

  _drawBeam(ctx, view, obs) {
    const { project } = view;
    const spec = OBSTACLE_SPECS.beam;
    const hw = obs.width * 0.5;

    const gbl = project(obs.x - hw, 0, obs.z);
    const gbr = project(obs.x + hw, 0, obs.z);
    const topL = project(obs.x - hw, obs.bottomY + obs.height, obs.z);
    const topR = project(obs.x + hw, obs.bottomY + obs.height, obs.z);
    const lowL = project(obs.x - hw, obs.bottomY, obs.z);
    const lowR = project(obs.x + hw, obs.bottomY, obs.z);
    if (!gbl || !gbr || !topL || !topR || !lowL || !lowR) return;

    this._drawFloorReflection(ctx, view, obs.x, obs.z, obs.width * 0.85, '#3a86ff', 0.16);

    ctx.strokeStyle = 'rgba(58, 134, 255, 0.8)';
    ctx.lineWidth = Math.max(1.8, gbl.scale * 0.085);
    ctx.beginPath();
    ctx.moveTo(gbl.x, gbl.y); ctx.lineTo(topL.x, topL.y);
    ctx.moveTo(gbr.x, gbr.y); ctx.lineTo(topR.x, topR.y);
    ctx.stroke();

    const box = this._drawBox3D(
      ctx, view, obs.x, obs.bottomY, obs.z, obs.width, obs.height, obs.depth,
      'rgba(10, 30, 78, 0.92)', 'rgba(6, 18, 52, 0.92)', 'rgba(24, 66, 150, 0.88)', spec.color
    );

    ctx.strokeStyle = '#9cc4ff';
    ctx.lineWidth = Math.max(2.2, lowL.scale * 0.095);
    ctx.beginPath();
    ctx.moveTo(lowL.x, lowL.y); ctx.lineTo(lowR.x, lowR.y);
    ctx.stroke();

    if (box) {
      const cx = (lowL.x + lowR.x) * 0.5;
      const cy = (box.ftl.y + lowL.y) * 0.5;
      const cw = Math.max(4, (lowR.x - lowL.x) * 0.16);
      const ch = Math.max(4, (lowL.y - box.ftl.y) * 0.2);
      ctx.strokeStyle = '#e6f0ff';
      ctx.lineWidth = Math.max(1.6, lowL.scale * 0.07);
      ctx.beginPath();
      for (const off of [-1.4, 0, 1.4]) {
        const ox = off * cw * 1.6;
        ctx.moveTo(cx + ox - cw, cy - ch * 0.5);
        ctx.lineTo(cx + ox, cy + ch * 0.85);
        ctx.lineTo(cx + ox + cw, cy - ch * 0.5);
      }
      ctx.stroke();
    }
  }

  _drawPhaseGate(ctx, view, obs, engine) {
    const { project } = view;
    const pal = engine.getPalette();
    const palette = pal[obs.phase] || pal.cyan;
    const matched = engine.player.phase === obs.phase || engine.player.hyperSurgeTimer > 0;

    this._drawFloorReflection(ctx, view, obs.x, obs.z, obs.width, palette.primary, matched ? 0.3 : 0.22);

    const hw = obs.width * 0.5;
    const bl = project(obs.x - hw, 0, obs.z);
    const br = project(obs.x + hw, 0, obs.z);
    const tl = project(obs.x - hw, obs.height, obs.z);
    const tr = project(obs.x + hw, obs.height, obs.z);
    if (!bl || !br || !tl || !tr) return;

    ctx.fillStyle = hexToRgba(palette.primary, matched ? 0.24 : 0.34);
    ctx.beginPath();
    ctx.moveTo(bl.x, bl.y); ctx.lineTo(br.x, br.y); ctx.lineTo(tr.x, tr.y); ctx.lineTo(tl.x, tl.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = Math.max(2, bl.scale * (matched ? 0.11 : 0.085));
    ctx.stroke();

    const cx = (bl.x + br.x) * 0.5;
    const cy = (bl.y + tl.y) * 0.5;
    const rx = Math.max(3, (br.x - bl.x) * 0.22);
    const ry = (bl.y - tl.y) * 0.18;
    ctx.strokeStyle = matched ? '#ffffff' : palette.core;
    ctx.lineWidth = Math.max(1.5, bl.scale * 0.065);
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry); ctx.lineTo(cx + rx, cy); ctx.lineTo(cx, cy + ry); ctx.lineTo(cx - rx, cy);
    ctx.closePath();
    ctx.stroke();
  }

  _drawDrone(ctx, view, obs, time) {
    const { project } = view;
    const bob = Math.sin(time * 8 + obs.id) * 0.16;
    const center = project(obs.x, 1.0 + bob, obs.z);
    const ground = project(obs.x, 0.02, obs.z);
    if (!center || !ground) return;

    const r = Math.max(4.5, center.scale * 0.76);

    ctx.fillStyle = 'rgba(255, 60, 90, 0.24)';
    ctx.beginPath();
    ctx.moveTo(center.x, center.y + r * 0.2);
    ctx.lineTo(ground.x + r * 0.9, ground.y);
    ctx.lineTo(ground.x - r * 0.9, ground.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2d0618';
    ctx.strokeStyle = '#ff4d6d';
    ctx.lineWidth = Math.max(1.6, center.scale * 0.072);
    ctx.beginPath();
    ctx.moveTo(center.x, center.y - r * 0.7);
    ctx.lineTo(center.x + r * 1.25, center.y - r * 0.05);
    ctx.lineTo(center.x + r * 0.55, center.y + r * 0.55);
    ctx.lineTo(center.x - r * 0.55, center.y + r * 0.55);
    ctx.lineTo(center.x - r * 1.25, center.y - r * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(center.x, center.y, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawCollectible(ctx, view, item, engine) {
    const { project } = view;
    const time = engine.time;
    const bob = Math.sin(time * 5.2 + item.id) * 0.14;
    const pos = project(item.x, item.y + bob, item.z);
    if (!pos) return;

    const fade = clamp(1 - item.z / view.farZ, 0.2, 1);
    const prevAlpha = ctx.globalAlpha;
    if (fade < 0.95) ctx.globalAlpha = fade;

    if (item.kind === 'shard') {
      // LUMEN coin: a gold disc that spins (width follows the turn), with a light core
      const r = Math.max(2.6, pos.scale * 0.3);
      const rx = Math.max(1.1, Math.abs(Math.cos(time * 3.2 + item.id)) * r);
      this._drawGlow(ctx, pos.x, pos.y, r * 2.1, '#ffcf55', 0.5);
      ctx.fillStyle = '#f2bf45';
      ctx.strokeStyle = '#8d5c10';
      ctx.lineWidth = Math.max(1, pos.scale * 0.03);
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx, r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff6d0';
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx * 0.45, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'crystal') {
      const r = Math.max(3, pos.scale * 0.42);
      this._drawGlow(ctx, pos.x, pos.y, r * 2.4, '#ff2b4a', 0.7);
      ctx.fillStyle = '#ff5a72';
      ctx.strokeStyle = '#ffd0d8';
      ctx.lineWidth = Math.max(1, pos.scale * 0.03);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - r * 1.3);
      ctx.lineTo(pos.x + r * 0.8, pos.y);
      ctx.lineTo(pos.x, pos.y + r * 1.3);
      ctx.lineTo(pos.x - r * 0.8, pos.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (item.kind === 'repair') {
      const color = POWERUP_SPECS.repair.color;
      const r = Math.max(6, pos.scale * 0.66);
      const pulse = 1 + 0.12 * Math.sin(time * 9 + item.id);
      this._drawGlow(ctx, pos.x, pos.y, r * 2.9 * pulse, color, 0.8);
      ctx.fillStyle = 'rgba(40, 6, 22, 0.9)';
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, pos.scale * 0.08);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3 + time * 0.8;
        const px = pos.x + Math.cos(a) * r * pulse;
        const py = pos.y + Math.sin(a) * r * pulse;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2.4, r * 0.28);
      ctx.beginPath();
      ctx.moveTo(pos.x - r * 0.42, pos.y); ctx.lineTo(pos.x + r * 0.42, pos.y);
      ctx.moveTo(pos.x, pos.y - r * 0.42); ctx.lineTo(pos.x, pos.y + r * 0.42);
      ctx.stroke();
    } else {
      const spec = POWERUP_SPECS[item.kind] || POWERUP_SPECS.shield;
      const color = spec.color;
      const r = Math.max(5.5, pos.scale * 0.62);

      this._drawGlow(ctx, pos.x, pos.y, r * 2.4, color, 0.65);

      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.6, pos.scale * 0.062);
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, r * 1.3, r * 0.46, time * 2.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - r * 0.92);
      ctx.lineTo(pos.x + r * 0.78, pos.y);
      ctx.lineTo(pos.x, pos.y + r * 0.92);
      ctx.lineTo(pos.x - r * 0.78, pos.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

    }
    ctx.globalAlpha = prevAlpha;
  }

  _drawWeather(ctx, view, biome, time) {
    if (!biome.weather || biome.weather === 'none') return;
    const { w, h } = view;

    if (biome.weather === 'embers') {
      ctx.fillStyle = '#ff6d00';
      for (let i = 0; i < this.weatherMotes.length; i++) {
        const m = this.weatherMotes[i];
        const x = ((m.u + Math.sin(time * 1.4 + m.phase) * 0.04 + 1) % 1) * w;
        const y = (1 - ((m.v + time * m.speed * 0.45) % 1)) * h;
        ctx.fillRect(x, y, m.size, m.size);
      }
    } else if (biome.weather === 'snow') {
      ctx.fillStyle = 'rgba(224,251,255,0.78)';
      for (let i = 0; i < this.weatherMotes.length; i++) {
        const m = this.weatherMotes[i];
        const x = ((m.u + time * m.drift * 0.35 + Math.sin(time + m.phase) * 0.02 + 2) % 1) * w;
        const y = ((m.v + time * m.speed * 0.42) % 1) * h;
        ctx.fillRect(x, y, m.size, m.size);
      }
    } else if (biome.weather === 'sand') {
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < this.weatherMotes.length; i++) {
        const m = this.weatherMotes[i];
        const x = ((m.u + time * m.speed * 0.9) % 1) * w;
        const y = ((m.v + time * 0.12) % 1) * h;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 14 + m.size * 3, y + 3);
      }
      ctx.stroke();
    } else if (biome.weather === 'spray' || biome.weather === 'spores') {
      ctx.fillStyle = biome.weather === 'spray' ? 'rgba(0,245,212,0.52)' : 'rgba(57,255,20,0.62)';
      for (let i = 0; i < this.weatherMotes.length; i++) {
        const m = this.weatherMotes[i];
        const x = ((m.u + Math.sin(time * 1.4 + m.phase) * 0.05 + 1) % 1) * w;
        const y = ((m.v + time * m.speed * 0.25) % 1) * h;
        ctx.fillRect(x, y, m.size, m.size);
      }
    }
  }

  _drawTrail(ctx, view, engine) {
    const { project } = view;
    const trail = engine.trail;
    if (trail.length < 3) return;

    const pal = engine.getPalette();
    const trailStyle = engine.trailId || 'ribbon';
    const pts = this._trailPts;
    pts.length = 0;

    for (let i = 0; i < trail.length; i++) {
      const node = trail[i];
      const p = i === 0 ? view.projectLocal(node.x, node.y, node.z) : project(node.x, node.y, node.z);
      if (!p) continue;
      const t = 1 - i / (trail.length - 1);
      pts.push({
        x: p.x,
        y: p.y,
        scale: p.scale,
        halfW: Math.max(1.2, p.scale * PHYSICS.orbRadius * 0.6 * t),
        t,
        phase: node.phase,
        hyper: node.hyper,
        ghost: node.ghost,
      });
    }
    if (pts.length < 2) return;

    const head = pts[0];
    const isPrism = head.hyper || trailStyle === 'prism';
    const hyperHue = (engine.time * 420) % 360;
    const primaryColor = isPrism
      ? `hsl(${hyperHue}, 100%, 64%)`
      : head.ghost
      ? '#c77dff'
      : pal[head.phase].primary;

    if (trailStyle === 'pulse') {
      ctx.strokeStyle = primaryColor;
      for (let i = 1; i < pts.length; i += 2) {
        const pt = pts[i];
        ctx.globalAlpha = pt.t * 0.72;
        ctx.lineWidth = Math.max(1.5, pt.scale * 0.055);
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, pt.halfW * 1.4, pt.halfW * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return;
    }

    if (trailStyle === 'twin') {
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = Math.max(2.5, head.halfW * 0.42);
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          const ox = side * pt.halfW * 0.85;
          if (i === 0) ctx.moveTo(pt.x + ox, pt.y);
          else ctx.lineTo(pt.x + ox, pt.y);
        }
        ctx.stroke();
      }
      return;
    }

    // Silky tapered polygon ribbon (zero per-frame gradient allocations — crisp translucent polygon + hot white filament!)
    ctx.fillStyle = isPrism ? primaryColor : hexToRgba(primaryColor, 0.55);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const prev = pts[Math.max(0, i - 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * curr.halfW;
      const ny = (dx / len) * curr.halfW;
      if (i === 0) ctx.moveTo(curr.x + nx, curr.y + ny);
      else ctx.lineTo(curr.x + nx, curr.y + ny);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const curr = pts[i];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const prev = pts[Math.max(0, i - 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * curr.halfW;
      const ny = (dx / len) * curr.halfW;
      ctx.lineTo(curr.x - nx, curr.y - ny);
    }
    ctx.closePath();
    ctx.fill();

    // Hot white plasma center filament
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = Math.max(2, head.halfW * 0.36);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    if (trailStyle === 'starlight') {
      ctx.fillStyle = '#ffffff';
      for (let i = 1; i < pts.length; i += 2) {
        const pt = pts[i];
        const spread = Math.sin(engine.time * 12 + i * 2.1) * pt.halfW * 1.4;
        const size = Math.max(2, pt.halfW * 0.32);
        ctx.fillRect(pt.x + spread - size * 0.5, pt.y - size * 0.5, size, size);
      }
    }
  }

  _drawPlayerCraft(ctx, view, engine) {
    const project = view.projectLocal;
    const p = engine.player;
    const hyper = p.hyperSurgeTimer > 0;
    const ghost = p.ghostTimer > 0;
    const pal = engine.getPalette();
    const palette = pal[p.phase];
    const primaryColor = hyper ? '#ffffff' : ghost ? '#c77dff' : palette.primary;

    const prevAlpha = ctx.globalAlpha;
    if (ghost) ctx.globalAlpha = 0.58;
    else if (p.invulnTimer > 0 && Math.floor(engine.time * 18) % 2 === 0) ctx.globalAlpha = 0.48;

    const orbCenterY = p.y + (engine.isDucking() ? PHYSICS.duckHeight * 0.5 : PHYSICS.orbRadius);
    const pos = project(p.x, orbCenterY, 0);
    const shadowPos = project(p.x, 0.02, 0);
    if (!pos) {
      ctx.globalAlpha = prevAlpha;
      return;
    }

    const rx = Math.max(8, pos.scale * PHYSICS.orbRadius * p.scaleX);
    const ry = Math.max(5, pos.scale * PHYSICS.orbRadius * p.scaleY);

    // Fast projected ground shadow
    if (shadowPos) {
      const hf = clamp(1 - p.y * 0.22, 0.25, 1);
      const sRad = Math.max(7, shadowPos.scale * PHYSICS.orbRadius * 1.38 * hf);
      ctx.fillStyle = hexToRgba(primaryColor, 0.38 * hf);
      ctx.beginPath();
      ctx.ellipse(shadowPos.x, shadowPos.y, sRad, sRad * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (p.magnetTimer > 0) {
      const pulse = 1.5 + 0.16 * Math.sin(engine.time * 11);
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx * pulse, ry * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Fast cached sprite halo instead of per-frame createRadialGradient!
    this._drawGlow(ctx, pos.x, pos.y, Math.max(rx, ry) * (hyper ? 3.1 : 2.35), primaryColor, 0.85);

    const craftId = engine.craftId || 'core';
    if (craftId === 'blade') {
      this._drawModelBlade(ctx, view, engine, pos, rx, ry, primaryColor, palette);
    } else if (craftId === 'prism') {
      this._drawModelPrism(ctx, view, engine, pos, rx, ry, primaryColor, palette);
    } else if (craftId === 'wheel') {
      this._drawModelWheel(ctx, engine, pos, rx, ry, primaryColor, palette);
    } else {
      this._drawModelCore(ctx, p, pos, rx, ry, primaryColor, palette);
    }

    if (p.shield) {
      const sr = Math.max(rx, ry) * 1.5;
      ctx.strokeStyle = '#39ff14';
      ctx.lineWidth = 2.4;
      ctx.fillStyle = 'rgba(57, 255, 20, 0.14)';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.globalAlpha = prevAlpha;
  }

  _drawModelCore(ctx, p, pos, rx, ry, primaryColor, palette) {
    // Crisp layered sphere without allocating RadialGradient every frame
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.core;
    ctx.beginPath();
    ctx.ellipse(pos.x - rx * 0.1, pos.y - ry * 0.12, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(pos.x - rx * 0.22, pos.y - ry * 0.24, rx * 0.36, ry * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, pos.scale * 0.048);
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, rx * 1.28, ry * 0.44, p.spinAngle * 0.35 + p.vx * 0.04, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = primaryColor;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, rx * 0.5, ry * 1.22, -p.spinAngle * 0.28, 0, Math.PI * 2);
    ctx.stroke();
  }

  _drawModelBlade(ctx, view, engine, pos, rx, ry, primaryColor, palette) {
    const project = view.projectLocal;
    const p = engine.player;
    const baseY = p.y + (engine.isDucking() ? 0.28 : 0.62);
    const bank = clamp(-p.vx * 0.055, -0.45, 0.45);
    const pitch = clamp(p.vy * 0.025, -0.22, 0.28);
    const cosB = Math.cos(bank), sinB = Math.sin(bank);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

    const xform = (lx, ly, lz) => {
      const sx = lx * p.scaleX, sy = ly * p.scaleY;
      const x1 = sx * cosB - sy * sinB;
      const y1 = sx * sinB + sy * cosB;
      return project(p.x + x1, baseY + (y1 * cosP - lz * sinP), y1 * sinP + lz * cosP);
    };

    const nose = xform(0, 0.04, 1.35);
    const canopyTop = xform(0, 0.42, 0.15);
    const tailCenter = xform(0, 0.14, -0.82);
    const wingL = xform(-1.05, -0.06, -0.62);
    const wingR = xform(1.05, -0.06, -0.62);
    const finL = xform(-0.48, 0.38, -0.78);
    const finR = xform(0.48, 0.38, -0.78);
    const thrL = xform(-0.34, 0.0, -0.82);
    const thrR = xform(0.34, 0.0, -0.82);

    if (!nose || !canopyTop || !tailCenter || !wingL || !wingR || !finL || !finR) {
      this._drawModelCore(ctx, p, pos, rx, ry, primaryColor, palette);
      return;
    }

    ctx.lineWidth = Math.max(1.5, pos.scale * 0.05);
    ctx.strokeStyle = primaryColor;

    ctx.fillStyle = '#0e0a24';
    ctx.beginPath();
    ctx.moveTo(nose.x, nose.y); ctx.lineTo(wingL.x, wingL.y); ctx.lineTo(tailCenter.x, tailCenter.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#18103a';
    ctx.beginPath();
    ctx.moveTo(nose.x, nose.y); ctx.lineTo(wingR.x, wingR.y); ctx.lineTo(tailCenter.x, tailCenter.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hexToRgba(primaryColor, 0.62);
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(nose.x, nose.y); ctx.lineTo(canopyTop.x, canopyTop.y); ctx.lineTo(tailCenter.x, tailCenter.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(wingL.x, wingL.y); ctx.lineTo(finL.x, finL.y); ctx.lineTo(tailCenter.x, tailCenter.y);
    ctx.moveTo(wingR.x, wingR.y); ctx.lineTo(finR.x, finR.y); ctx.lineTo(tailCenter.x, tailCenter.y);
    ctx.stroke();

    if (thrL && thrR) {
      const tr = Math.max(3.5, pos.scale * 0.16);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(thrL.x, thrL.y, tr, 0, Math.PI * 2);
      ctx.arc(thrR.x, thrR.y, tr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawModelPrism(ctx, view, engine, pos, rx, ry, primaryColor, palette) {
    const project = view.projectLocal;
    const p = engine.player;
    const baseY = p.y + (engine.isDucking() ? 0.3 : 0.65);
    const aY = engine.time * 2.4;
    const aX = Math.sin(engine.time * 1.5) * 0.35;
    const cy = Math.cos(aY), sy = Math.sin(aY);
    const cx = Math.cos(aX), sx = Math.sin(aX);

    const r = 0.72;
    const rawVerts = [
      [0, r * 1.25 * p.scaleY, 0],
      [0, -r * 1.25 * p.scaleY, 0],
      [r * p.scaleX, 0, 0],
      [0, 0, r],
      [-r * p.scaleX, 0, 0],
      [0, 0, -r],
    ];

    const verts = rawVerts.map(([vx, vy, vz]) => {
      const x1 = vx * cy - vz * sy;
      const z1 = vx * sy + vz * cy;
      return { proj: project(p.x + x1, baseY + (vy * cx - z1 * sx), vy * sx + z1 * cx), z: vy * sx + z1 * cx };
    });

    if (verts.some((v) => !v.proj)) return;

    const faces = [
      [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 2],
      [1, 3, 2], [1, 4, 3], [1, 5, 4], [1, 2, 5],
    ];
    ctx.lineWidth = Math.max(1.4, pos.scale * 0.048);
    const order = faces
      .map((f, idx) => ({ idx, depth: (verts[f[0]].z + verts[f[1]].z + verts[f[2]].z) / 3 }))
      .sort((a, b) => b.depth - a.depth);
    for (let k = 0; k < order.length; k++) {
      const i = order[k].idx;
      const [i0, i1, i2] = faces[i];
      const depth = order[k].depth;
      const v0 = verts[i0].proj, v1 = verts[i1].proj, v2 = verts[i2].proj;
      ctx.fillStyle = hexToRgba(depth < 0 ? primaryColor : palette.dark, i < 4 ? 0.6 : 0.3);
      ctx.strokeStyle = depth < 0 ? '#ffffff' : primaryColor;
      ctx.beginPath();
      ctx.moveTo(v0.x, v0.y); ctx.lineTo(v1.x, v1.y); ctx.lineTo(v2.x, v2.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  _drawModelWheel(ctx, engine, pos, rx, ry, primaryColor, palette) {
    const p = engine.player;
    const lean = clamp(p.vx * 0.032, -0.42, 0.42);
    const outerR = Math.max(rx, ry) * 1.18;
    const thickX = Math.max(7, outerR * 0.38);

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(lean);

    ctx.fillStyle = '#09061a';
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = Math.max(3, pos.scale * 0.11);
    ctx.beginPath();
    ctx.ellipse(0, 0, thickX, outerR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, pos.scale * 0.045);
    ctx.beginPath();
    ctx.ellipse(0, 0, thickX * 0.65, outerR * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = palette.core;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const sy = Math.sin(p.spinAngle * 0.45 + (i * Math.PI) / 2) * outerR * 0.68;
      ctx.moveTo(-thickX * 0.55, sy);
      ctx.lineTo(thickX * 0.55, sy);
    }
    ctx.stroke();

    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(3.5, outerR * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawParticles(ctx, view, particles) {
    if (particles.length === 0) return;
    const project = view.projectLocal;
    const prevAlpha = ctx.globalAlpha;

    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const pos = project(pt.x, pt.y, pt.z);
      if (!pos) continue;
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.globalAlpha = alpha;

      if (pt.kind === 'spark') {
        ctx.fillStyle = pt.color;
        const size = Math.max(2, pt.size * (pos.scale / 72));
        ctx.fillRect(pos.x - size * 0.5, pos.y - size * 0.5, size, size);
      } else if (pt.kind === 'ring') {
        const r = pt.radius * pos.scale * 0.42;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.5, 3.6 * alpha);
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y, r, r * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = prevAlpha;
  }

  _drawSpeedLines(ctx, view, engine) {
    if (this.reducedMotion || engine.state !== 'playing') return;
    const intensity = clamp(
      (engine.speed - PHYSICS.baseSpeed - 10) / (PHYSICS.maxSpeed - PHYSICS.baseSpeed - 10) +
        (engine.player.hyperSurgeTimer > 0 ? 0.6 : 0) +
        (engine.player.boostTimer > 0 ? 0.35 : 0),
      0,
      1
    );
    if (intensity <= 0.06) return;

    const { w, h, cx, horizonY } = view;
    const maxR = Math.hypot(w, h) * 0.62;
    ctx.strokeStyle = `rgba(180,245,255,${(intensity * 0.26).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < this.speedLines.length; i++) {
      const line = this.speedLines[i];
      const cycle = (line.offset + engine.time * (1.8 + intensity * 2.2)) % 1;
      const r0 = maxR * (0.5 + cycle * 0.5);
      const r1 = r0 + maxR * line.len * (0.6 + intensity * 0.8);
      const cos = Math.cos(line.angle), sin = Math.sin(line.angle);
      ctx.moveTo(cx + cos * r0, horizonY + sin * r0);
      ctx.lineTo(cx + cos * r1, horizonY + sin * r1);
    }
    ctx.stroke();
  }

  _drawPopups(ctx, view, popups) {
    if (popups.length === 0) return;
    const project = view.projectLocal;
    ctx.textAlign = 'center';
    ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
    const prevAlpha = ctx.globalAlpha;

    for (let i = 0; i < popups.length; i++) {
      const pop = popups[i];
      const pos = project(pop.x, pop.y, 0);
      if (!pos) continue;
      ctx.globalAlpha = clamp(pop.life / pop.maxLife, 0, 1);
      ctx.fillStyle = '#060312';
      ctx.fillText(pop.text, pos.x + 1.5, pos.y + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pos.x, pos.y);
    }
    ctx.globalAlpha = prevAlpha;
  }

  _drawPostFX(ctx, view, engine) {
    const { w, h } = view;
    if (engine.player.chronoTimer > 0) {
      ctx.fillStyle = 'rgba(20, 120, 200, 0.14)';
      ctx.fillRect(0, 0, w, h);
    }
    if (engine.flashAlpha > 0.015) {
      const scale = this.reducedMotion ? 0.2 : 1.0;
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = engine.flashAlpha * scale;
      ctx.fillStyle = engine.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = prev;
    }
  }
}
