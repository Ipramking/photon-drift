import * as THREE from 'three';

/**
 * Vertigo world bend (GAME-DESIGN §7), shared by every material in the run scene:
 * x sideways curve, y hills, z barrel-roll twist (rad/m), w crest. Zero at the runner.
 */
export const BEND = { value: new THREE.Vector4() };

const PROJECT_BENT = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 bentWorld = modelMatrix * mvPosition;
bentWorld.xyz = bendWorld( bentWorld.xyz );
mvPosition = viewMatrix * bentWorld;
gl_Position = projectionMatrix * mvPosition;
`;

/** Makes a built-in three.js material follow the world bend (once). */
export function bendMaterial(material, bendGlsl) {
  if (!material || material.userData.bendPatched || material.isShaderMaterial) return;
  if (Object.prototype.hasOwnProperty.call(material, 'onBeforeCompile')) return; // runner etc.
  material.userData.bendPatched = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBend = BEND;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
${bendGlsl}`)
      .replace('#include <project_vertex>', PROJECT_BENT);
  };
  material.needsUpdate = true;
}
