import * as Three from 'three';

/**
 * Injects soft subsurface backlit translucency + warm foliage sheen into MeshStandardMaterial
 * so leaves and petals glow realistically when backlit by the studio sun.
 */
export function applyFoliageTranslucency(
  material: Three.MeshStandardMaterial,
  strength: number,
  tintHex = '#a8d968',
): void {
  if (strength <= 0.01) return;
  const tint = new Three.Color(tintHex);
  const clampedStrength = Math.max(0, Math.min(1, strength));
  material.customProgramCacheKey = () => `flora-sss-${clampedStrength.toFixed(2)}-${tint.getHexString()}`;
  material.onBeforeCompile = shader => {
    shader.uniforms.uFloraSssStrength = { value: clampedStrength };
    shader.uniforms.uFloraSssColor = { value: tint };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uFloraSssStrength;
        uniform vec3 uFloraSssColor;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDirNorm = normalize(vViewPosition);
        vec3 sunApprox = normalize(vec3(0.55, 0.72, 0.42));
        float backLight = pow(clamp(dot(-viewDirNorm, sunApprox), 0.0, 1.0), 2.4);
        float rimGlow = pow(1.0 - abs(dot(normalize(vNormal), viewDirNorm)), 2.2) * 0.35;
        vec3 sssTint = mix(diffuseColor.rgb, uFloraSssColor, 0.32);
        gl_FragColor.rgb += sssTint * (backLight * 0.48 + rimGlow * 0.28 + 0.06) * uFloraSssStrength;
        #include <dithering_fragment>`,
      );
  };
}

export function disposePlantMaterial(material: Three.Material): void {
  if (material instanceof Three.MeshStandardMaterial) {
    for (const texture of new Set([
      material.map,
      material.bumpMap,
      material.normalMap,
      material.roughnessMap,
      material.aoMap,
      material.alphaMap,
    ])) {
      texture?.dispose();
    }
  }
  material.dispose();
}
