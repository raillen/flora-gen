import * as Three from 'three';
import { styleValue } from '../../model/assets/vegetation-style';
import type { StyleOptions, VegetationStyle } from '../../model/assets/vegetation-style';
import { generatePainterlyPbrPixels } from './pbr-engine';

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

function createRetroDitherTexture(options: StyleOptions | undefined): Three.DataTexture {
  const size = Math.round(styleValue('retro-ps1', options, 'textureSize', 64));
  const steps = Math.max(3, Math.round(styleValue('retro-ps1', options, 'paletteSteps', 12)));
  const pixels = new Uint8ClampedArray(size * size * 4);
  const bayer4 = [
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5,
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4;
      const dither = (bayer4[(y & 3) * 4 + (x & 3)]! / 16 - 0.5) * 0.14;
      const grain = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 0.06;
      const raw = Math.max(0.55, Math.min(1, 0.90 + dither + grain));
      const quantized = Math.round(raw * (steps - 1)) / (steps - 1);
      const byte = Math.round(quantized * 255);
      pixels[offset] = byte;
      pixels[offset + 1] = byte;
      pixels[offset + 2] = byte;
      pixels[offset + 3] = 255;
    }
  }

  const map = new Three.DataTexture(pixels, size, size, Three.RGBAFormat);
  map.encoding = Three.sRGBEncoding;
  map.wrapS = map.wrapT = Three.RepeatWrapping;
  map.magFilter = Three.NearestFilter;
  map.minFilter = Three.NearestFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  return map;
}

export function createArtMaterial(
  style: VegetationStyle,
  options: StyleOptions | undefined,
  base: Three.MeshStandardMaterial,
  _isBark: boolean,
): Three.Material {
  if (style === 'toon') {
    const bands = Math.max(2, Math.round(styleValue(style, options, 'bands', 3)));
    const pixels = new Uint8Array(bands * 4);
    for (let i = 0; i < bands; i++) {
      const value = Math.round(255 * (0.30 + (0.70 * i) / (bands - 1)));
      pixels.set([value, value, value, 255], i * 4);
    }
    const gradient = new Three.DataTexture(pixels, bands, 1, Three.RGBAFormat);
    gradient.minFilter = gradient.magFilter = Three.NearestFilter;
    gradient.needsUpdate = true;
    const toon = new Three.MeshToonMaterial({
      vertexColors: base.vertexColors,
      color: base.color.clone(),
      side: base.side,
      gradientMap: gradient,
    });
    return toon;
  }

  if (style === 'hand-painted') {
    const scale = styleValue(style, options, 'brushScale', 3);
    const strength = styleValue(style, options, 'brushStrength', 0.55);
    const painterly = generatePainterlyPbrPixels(scale, strength, 256);

    const toView = (buf: Uint8ClampedArray) =>
      new Uint8Array(buf.buffer as ArrayBuffer, buf.byteOffset, buf.byteLength);

    const albedo = new Three.DataTexture(toView(painterly.albedo), painterly.size, painterly.size, Three.RGBAFormat);
    albedo.encoding = Three.sRGBEncoding;
    albedo.wrapS = albedo.wrapT = Three.RepeatWrapping;
    albedo.needsUpdate = true;

    const normal = new Three.DataTexture(toView(painterly.normal), painterly.size, painterly.size, Three.RGBAFormat);
    normal.encoding = Three.LinearEncoding;
    normal.wrapS = normal.wrapT = Three.RepeatWrapping;
    normal.needsUpdate = true;

    const roughness = new Three.DataTexture(toView(painterly.roughness), painterly.size, painterly.size, Three.RGBAFormat);
    roughness.encoding = Three.LinearEncoding;
    roughness.wrapS = roughness.wrapT = Three.RepeatWrapping;
    roughness.needsUpdate = true;

    base.map = albedo;
    base.normalMap = normal;
    base.normalScale.set(0.55, 0.55);
    base.roughnessMap = roughness;
    base.roughness = 0.86;
    return base;
  }

  if (style === 'retro-ps1') {
    base.map = createRetroDitherTexture(options);
    base.flatShading = true;
    base.roughness = 0.92;
    return base;
  }

  if (style === 'low-poly' || style === 'voxel') {
    base.flatShading = true;
    base.roughness = style === 'voxel' ? 0.80 : 0.76;
    return base;
  }

  return base;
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
  if (material instanceof Three.MeshToonMaterial) {
    material.map?.dispose();
    material.gradientMap?.dispose();
  }
  material.dispose();
}

/** Replaces only material resources, preserving geometry and the wind state. */
export function refreshArtMaterials(group: Three.Group, style: VegetationStyle, options?: StyleOptions): void {
  group.traverse(object => {
    if (!(object instanceof Three.Mesh)) return;
    const previous = object.material;
    const base = new Three.MeshStandardMaterial({
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0,
      side: object.name === 'bark' ? Three.FrontSide : Three.DoubleSide,
    });
    const next = createArtMaterial(style, options, base, object.name === 'bark');
    if (next !== base) base.dispose();
    next.name = object.name;
    object.material = next;
    for (const material of [previous].flat()) disposePlantMaterial(material);
  });
}

const MATERIAL_ONLY_STYLE_KEYS = ['brushScale', 'brushStrength', 'bands', 'textureSize'];

export function materialOnlyEdit(
  previous: { style: string; styleOptions?: StyleOptions },
  next: { style: string; styleOptions?: StyleOptions },
): boolean {
  const { styleOptions: before, ...previousGeometry } = previous;
  const { styleOptions: after, ...nextGeometry } = next;
  if (JSON.stringify(previousGeometry) !== JSON.stringify(nextGeometry)) return false;
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const changed = [...keys].filter(
    key => before?.[key as keyof StyleOptions] !== after?.[key as keyof StyleOptions],
  );
  return changed.length > 0 && changed.every(key => MATERIAL_ONLY_STYLE_KEYS.includes(key));
}
