import * as THREE from 'three';
import { BRIGHT_FRAG, COMPOSITE_FRAG, DOWN_FRAG, FULLSCREEN_VERT, UP_FRAG } from './shaders.js';

function passMaterial(fragmentShader, uniforms, toneMapped = false) {
  return new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped,
  });
}

/**
 * Mobile-friendly post stack: HDR scene target -> soft-threshold bright pass at
 * half resolution -> dual-filter (Kawase-style) blur chain with additive
 * upsampling -> one composite pass (bloom, aberration, speed streaks, chrono tint,
 * flash, vignette, ACES tone mapping, sRGB).
 */
export class PostPipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);

    const ext = renderer.extensions;
    this.hdrType =
      ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float')
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType;

    this.bloomEnabled = true;
    this.levels = 4;
    this.samples = 0;
    this.width = 1;
    this.height = 1;
    this.sceneRT = null;
    this.down = [];
    this.up = [];

    this.brightMat = passMaterial(BRIGHT_FRAG, {
      tInput: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uThreshold: { value: 1.0 },
    });
    this.downMat = passMaterial(DOWN_FRAG, { tInput: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.upMat = passMaterial(UP_FRAG, {
      tInput: { value: null },
      tAdd: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uAddWeight: { value: 1.0 },
    });
    this.compositeMat = passMaterial(
      COMPOSITE_FRAG,
      {
        tScene: { value: null },
        tBloom: { value: null },
        uBloom: { value: 0.85 },
        uHasBloom: { value: 1 },
        uAberration: { value: 0 },
        uVignette: { value: 0.55 },
        uSpeedLines: { value: 0 },
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector2(0.5, 0.59) },
        uFlashColor: { value: new THREE.Color(1, 1, 1) },
        uFlash: { value: 0 },
        uChrono: { value: 0 },
        uAspect: { value: 1 },
        uKaleido: { value: 0 },
        uGlitch: { value: 0 },
      },
      true
    );
  }

  configure({ bloom = true, levels = 4, samples = 0 } = {}) {
    const changed = bloom !== this.bloomEnabled || levels !== this.levels || samples !== this.samples;
    this.bloomEnabled = bloom;
    this.levels = Math.max(2, Math.min(6, levels));
    this.samples = samples;
    if (changed) this.setSize(this.width, this.height, true);
  }

  _disposeTargets() {
    if (this.sceneRT) this.sceneRT.dispose();
    for (const rt of this.down) rt.dispose();
    for (const rt of this.up) rt.dispose();
    this.sceneRT = null;
    this.down = [];
    this.up = [];
  }

  setSize(width, height, force = false) {
    width = Math.max(1, Math.floor(width));
    height = Math.max(1, Math.floor(height));
    if (!force && width === this.width && height === this.height && this.sceneRT) return;
    this.width = width;
    this.height = height;
    this._disposeTargets();

    this.sceneRT = new THREE.WebGLRenderTarget(width, height, {
      type: this.hdrType,
      samples: this.samples,
      depthBuffer: true,
      stencilBuffer: false,
    });
    if (!this.bloomEnabled) return;
    let w = width;
    let h = height;
    for (let i = 0; i < this.levels; i++) {
      w = Math.max(1, Math.floor(w / 2));
      h = Math.max(1, Math.floor(h / 2));
      const opts = { type: this.hdrType, depthBuffer: false, stencilBuffer: false };
      this.down.push(new THREE.WebGLRenderTarget(w, h, opts));
      if (i < this.levels - 1) this.up.push(new THREE.WebGLRenderTarget(w, h, opts));
    }
  }

  _pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  /** fx: { time, aberration, speedLines, flashColor (THREE.Color), flash, chrono, center (Vector2), aspect, bloomStrength, threshold } */
  render(scene, camera, fx) {
    const r = this.renderer;
    r.setRenderTarget(this.sceneRT);
    r.render(scene, camera);

    let bloomTex = null;
    if (this.bloomEnabled && this.down.length) {
      const b = this.brightMat.uniforms;
      b.tInput.value = this.sceneRT.texture;
      b.uTexel.value.set(0.5 / this.width, 0.5 / this.height);
      b.uThreshold.value = fx.threshold ?? 1.0;
      this._pass(this.brightMat, this.down[0]);

      for (let i = 1; i < this.down.length; i++) {
        const src = this.down[i - 1];
        this.downMat.uniforms.tInput.value = src.texture;
        this.downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        this._pass(this.downMat, this.down[i]);
      }
      let current = this.down[this.down.length - 1];
      for (let i = this.up.length - 1; i >= 0; i--) {
        const u = this.upMat.uniforms;
        u.tInput.value = current.texture;
        u.tAdd.value = this.down[i].texture;
        u.uTexel.value.set(1 / current.width, 1 / current.height);
        u.uAddWeight.value = 1.0;
        this._pass(this.upMat, this.up[i]);
        current = this.up[i];
      }
      bloomTex = current.texture;
    }

    const c = this.compositeMat.uniforms;
    c.tScene.value = this.sceneRT.texture;
    c.tBloom.value = bloomTex;
    c.uHasBloom.value = bloomTex ? 1 : 0;
    c.uBloom.value = fx.bloomStrength ?? 0.85;
    c.uAberration.value = fx.aberration || 0;
    c.uSpeedLines.value = fx.speedLines || 0;
    c.uTime.value = fx.time || 0;
    if (fx.center) c.uCenter.value.copy(fx.center);
    if (fx.flashColor) c.uFlashColor.value.copy(fx.flashColor);
    c.uFlash.value = fx.flash || 0;
    c.uChrono.value = fx.chrono || 0;
    c.uAspect.value = fx.aspect || this.width / this.height;
    c.uVignette.value = fx.vignette ?? 0.55;
    c.uKaleido.value = fx.kaleido || 0;
    c.uGlitch.value = fx.glitch || 0;
    this._pass(this.compositeMat, null);
  }

  dispose() {
    this._disposeTargets();
    this.brightMat.dispose();
    this.downMat.dispose();
    this.upMat.dispose();
    this.compositeMat.dispose();
    this.quad.geometry.dispose();
  }
}
