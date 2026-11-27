import * as Three from 'three';
import type { CreateMaterial, MaterialOptions } from '../building/materials';
import type { BuildingParameters } from '../model/parameters';
import type { ShaderSettings, ViewportSettings } from '../model/settings';
import { getSunDirection } from './lighting';
import { outlineFragmentShader, outlineVertexShader, shaderDefinitions } from './shaders';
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
  const shaderUniforms: ReturnType<typeof createShaderUniforms>[] = [];
  const outlineColor = new Three.Color();
  const outlineUniforms = { outlineWidth: { value: settings.shader.outlineWidth }, outlineColorValue: { value: outlineColor } };
  const outlineMaterial = shaderDefinitions[settings.shader.mode].usesOutline && !settings.viewport.wireframe
    ? new Three.ShaderMaterial({
        vertexShader: outlineVertexShader,
        fragmentShader: outlineFragmentShader,
        side: Three.BackSide,
        uniforms: outlineUniforms,
      })
    : null;
  if (outlineMaterial) materials.push(outlineMaterial);

  const createMaterial: CreateMaterial = (colorValue, options = {}) => {
    const color = new Three.Color(colorValue);
    const textureKey = options.textureKey ?? 'none';
    const texture = settings.textures[textureKey];
    const textureStrength = textureKey === 'none' ? 0 : settings.parameters.textureStrength;
    let material: Three.Material;

    if (settings.shader.mode === 'standard') {
      material = options.isGlass
        ? createReflectiveGlass(color, options.opacity ?? 1, settings)
        : createStandardMaterial(color, options, texture, textureStrength, settings);
    } else {
      const uniforms = createShaderUniforms(color, texture.map, textureStrength, options);
      shaderUniforms.push(uniforms);
      material = createCustomMaterial(settings, options, uniforms);
    }
    materials.push(material);
    return material;
  };

  function updateUniforms(shader: ShaderSettings, isNight: boolean) {
    if (shaderUniforms.length > 0) {
      const sunDirection = getSunDirection(shader.sunAngle, isNight);
      for (const uniforms of shaderUniforms) {
        uniforms.sunDirection.value.copy(sunDirection);
        uniforms.ambientLightColor.value.setHex(isNight ? 0x283556 : 0x8899b4);
        uniforms.rimLightColor.value.setHex(isNight ? 0x60a5fa : 0xfffbeb);
        uniforms.celBandCount.value = shader.celBands;
        uniforms.rimLightStrength.value = shader.rimPower;
        uniforms.nightEnabled.value = isNight ? 1 : 0;
      }
    }
    outlineUniforms.outlineWidth.value = shader.outlineWidth;
    outlineColor.setHex(shader.mode === 'blueprint' ? 0xe0f2fe : 0x1e293b);
  }

  function updateAnimationTime(elapsedSeconds: number) {
    for (const uniforms of shaderUniforms) uniforms.elapsedTime.value = elapsedSeconds;
  }

  function dispose() {
    for (const material of materials) material.dispose();
  }

  return { createMaterial, outlineMaterial, updateUniforms, updateAnimationTime, dispose };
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

function createShaderUniforms(color: Three.Color, texture: Three.Texture, strength: number, options: MaterialOptions) {
  return {
    materialColor: { value: color },
    surfaceTexture: { value: texture },
    surfaceTextureStrength: { value: strength },
    sunDirection: { value: new Three.Vector3() },
    ambientLightColor: { value: new Three.Color() },
    rimLightColor: { value: new Three.Color() },
    celBandCount: { value: 0 },
    rimLightStrength: { value: 0 },
    emissiveStrength: { value: options.emissive ?? 0 },
    materialOpacity: { value: options.opacity ?? 1 },
    glassEnabled: { value: options.isGlass ? 1 : 0 },
    nightEnabled: { value: 0 },
    elapsedTime: { value: 0 },
  };
}

function createCustomMaterial(
  { shader, viewport }: MaterialSettings,
  { opacity = 1, isGlass = false, side = Three.FrontSide }: MaterialOptions,
  uniforms: ReturnType<typeof createShaderUniforms>,
) {
  const definition = shaderDefinitions[shader.mode];
  const isHologram = shader.mode === 'holo';
  return new Three.ShaderMaterial({
    vertexShader: definition.vertexSource,
    fragmentShader: definition.fragmentSource,
    transparent: opacity < 1 || isGlass || isHologram,
    side: isHologram || isGlass ? Three.DoubleSide : side,
    wireframe: viewport.wireframe,
    depthWrite: !isHologram && !isGlass && opacity >= 1,
    uniforms,
  });
}
