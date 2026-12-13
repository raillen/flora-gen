import * as Three from 'three';
import type { CreateMaterial, MaterialOptions } from '../building/materials';
import type { BuildingParameters } from '../model/parameters';
import type { ShaderSettings, ViewportSettings } from '../model/settings';
import type { ProceduralTextures } from './textures';

interface MaterialSettings {
  parameters: BuildingParameters;
  shader: ShaderSettings;
  viewport: ViewportSettings;
  textures: ProceduralTextures;
  environment: Three.CubeTexture;
}

export function createMaterialSet(settings: MaterialSettings) {
  const materials: Three.Material[] = [];

  const createMaterial: CreateMaterial = (colorValue, options = {}) => {
    const color = new Three.Color(colorValue);
    const textureKey = options.textureKey ?? 'none';
    const texture = settings.textures[textureKey];
    const textureStrength = textureKey === 'none' ? 0 : settings.parameters.textureStrength;
    const isCartoon = settings.shader.mode === 'cartoon';

    const material: Three.Material = options.isGlass
      ? createReflectiveGlass(color, options.opacity ?? 1, settings)
      : isCartoon
        ? createCartoonMaterial(color, options, settings)
        : createStandardMaterial(color, options, texture, textureStrength, settings);
    materials.push(material);
    return material;
  };

  function updateUniforms(_shader: ShaderSettings, _isNight: boolean) {}

  function updateAnimationTime(_elapsedSeconds: number) {}

  function dispose() {
    for (const material of materials) material.dispose();
  }

  return { createMaterial, outlineMaterial: null, updateUniforms, updateAnimationTime, dispose };
}

function createReflectiveGlass(color: Three.Color, opacity: number, { environment, viewport }: MaterialSettings) {
  return new Three.MeshPhysicalMaterial({
    color,
    roughness: 0.06,
    metalness: 0.08,
    reflectivity: 0.95,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity,
    side: Three.DoubleSide,
    depthWrite: false,
    envMap: environment,
    envMapIntensity: viewport.isNight ? 0.75 : 1.55,
    wireframe: viewport.wireframe,
  });
}

function createStandardMaterial(
  color: Three.Color,
  options: MaterialOptions,
  texture: ProceduralTextures[keyof ProceduralTextures],
  textureStrength: number,
  { environment, viewport }: MaterialSettings,
) {
  const { opacity = 1, emissive = 0, side = Three.FrontSide, bumpScale = 0.04,
    roughness = 0.78, metalness = 0.05, flatShading = true } = options;
  const usesTexture = textureStrength > 0.02;

  return new Three.MeshStandardMaterial({
    color: usesTexture ? color.clone().lerp(new Three.Color(0xffffff), 0.05) : color,
    map: usesTexture ? texture.map : null,
    bumpMap: usesTexture ? texture.bump : null,
    bumpScale: usesTexture ? bumpScale * textureStrength : 0,
    roughness,
    metalness,
    flatShading,
    transparent: opacity < 1,
    opacity,
    side,
    envMap: environment,
    envMapIntensity: metalness > 0.3 ? 1.15 : 0.42,
    wireframe: viewport.wireframe,
    emissive: emissive > 0 ? color.clone() : new Three.Color(0x000000),
    emissiveIntensity: emissive * 1.15,
  });
}

function createCartoonMaterial(
  color: Three.Color,
  options: MaterialOptions,
  { environment, viewport }: MaterialSettings,
) {
  const { opacity = 1, emissive = 0, side = Three.FrontSide } = options;
  return new Three.MeshStandardMaterial({
    color,
    roughness: 0.78,
    metalness: 0.02,
    flatShading: false,
    transparent: opacity < 1,
    opacity,
    side,
    envMap: environment,
    envMapIntensity: 0.22,
    wireframe: viewport.wireframe,
    emissive: emissive > 0 ? color.clone() : new Three.Color(0x000000),
    emissiveIntensity: emissive * 0.9,
  });
}
