import * as Three from 'three';
import { buildCoveragePreservingMipmaps } from '../../core/textures/foliage-mips';
import { createZipArchive } from '../../export/zip';
import type { ZipEntry } from '../../export/zip';
import type { PbrChannelKey, PbrPixelSet } from './pbr-engine';

export type MaterialSlotId = 'bark' | 'foliage' | 'flowers' | 'corollas' | 'surface' | 'soil' | 'petals';

export interface MaterialChannelMetadata {
  readonly key: PbrChannelKey;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly filenameSuffix: string;
  readonly isColorData: boolean;
}

export const PBR_CHANNEL_LIST: readonly MaterialChannelMetadata[] = [
  {
    key: 'albedo',
    label: 'Albedo (Cor Base)',
    shortLabel: 'Albedo',
    description: 'Define a cor pura da superfície e o recorte de transparência (alpha) em folhas e flores.',
    filenameSuffix: 'albedo',
    isColorData: true,
  },
  {
    key: 'normal',
    label: 'Normal Map (Relevo)',
    shortLabel: 'Normal',
    description: 'Simula micro-relevo de nervuras, fissuras e fibras sob a luz sem aumentar polígonos.',
    filenameSuffix: 'normal',
    isColorData: false,
  },
  {
    key: 'roughness',
    label: 'Roughness (Rugosidade)',
    shortLabel: 'Roughness',
    description: 'Controla o brilho especular: áreas escuras ficam acetinadas, áreas claras ficam foscas.',
    filenameSuffix: 'roughness',
    isColorData: false,
  },
  {
    key: 'ao',
    label: 'Ambient Occlusion (AO)',
    shortLabel: 'AO',
    description: 'Escurece fendas de casca e camadas internas de folhagem para dar profundidade natural.',
    filenameSuffix: 'ao',
    isColorData: false,
  },
  {
    key: 'height',
    label: 'Height / Displacement',
    shortLabel: 'Height',
    description: 'Mapa de elevação em escala de cinza útil para parallax, displacement ou máscaras em shaders.',
    filenameSuffix: 'height',
    isColorData: false,
  },
];

export interface MaterialSlotMeta {
  readonly id: MaterialSlotId;
  readonly label: string;
  readonly description: string;
  readonly isTileable: boolean;
  readonly usesAlpha: boolean;
}

export const MATERIAL_SLOT_META: Record<MaterialSlotId, MaterialSlotMeta> = {
  bark: {
    id: 'bark',
    label: 'Casca e Madeira',
    description: 'Aplicado ao tronco, raízes expostas, ramos principais e hastes lenhosas.',
    isTileable: true,
    usesAlpha: false,
  },
  foliage: {
    id: 'foliage',
    label: 'Folhagem',
    description: 'Atlas botânico ou lâminas de folhas que compõem o volume da copa e dos ramos.',
    isTileable: false,
    usesAlpha: true,
  },
  flowers: {
    id: 'flowers',
    label: 'Flores e Cachos',
    description: 'Pétalas e cachos florais distribuídos nas pontas dos ramos em floração.',
    isTileable: false,
    usesAlpha: true,
  },
  corollas: {
    id: 'corollas',
    label: 'Corolas 3D',
    description: 'Geometria volumétrica das corolas tubulares e sépalas de destaque.',
    isTileable: false,
    usesAlpha: false,
  },
  surface: {
    id: 'surface',
    label: 'Superfície Principal',
    description: 'Material estrutural principal da planta (frutos, casca, madeira, talos ou suporte).',
    isTileable: true,
    usesAlpha: false,
  },
  soil: {
    id: 'soil',
    label: 'Base e Substrato',
    description: 'Terra, substrato, argamassa, base de apoio ou acabamento secundário do prop.',
    isTileable: true,
    usesAlpha: false,
  },
  petals: {
    id: 'petals',
    label: 'Pétalas e Destaques',
    description: 'Pétalas botânicas, luminárias, vidro, água ou elementos de acento do prop.',
    isTileable: true,
    usesAlpha: false,
  },
};

export interface MaterialSlotAdjustments {
  tintColor: string;
  roughness: number;
  metalness: number;
  normalScale: number;
  repeat: number;
  aoIntensity: number;
  translucency: number;
}

export interface CustomChannelOverride {
  texture: Three.Texture;
  previewDataUrl: string;
  fileName: string;
  width: number;
  height: number;
}

export interface MaterialSlotState {
  id: MaterialSlotId;
  adjustments: MaterialSlotAdjustments;
  customChannels: Partial<Record<PbrChannelKey, CustomChannelOverride>>;
}

export interface ProceduralSlotPack {
  slotId: MaterialSlotId;
  pixels: PbrPixelSet;
  textures: Record<PbrChannelKey, Three.DataTexture>;
  dispose(): void;
}

export function defaultSlotAdjustments(slotId: MaterialSlotId): MaterialSlotAdjustments {
  const isRoughBase = slotId === 'bark' || slotId === 'soil' || slotId === 'surface';
  return {
    tintColor: '#ffffff',
    roughness:
      slotId === 'bark' || slotId === 'soil'
        ? 0.92
        : slotId === 'surface'
          ? 0.78
          : slotId === 'foliage'
            ? 0.62
            : 0.56,
    metalness: 0,
    normalScale: isRoughBase ? 1.05 : 0.85,
    repeat: 1,
    aoIntensity: isRoughBase ? 0.68 : 0.55,
    translucency: isRoughBase ? 0 : slotId === 'foliage' ? 0.35 : 0.45,
  };
}

/** Converts a PbrPixelSet into properly encoded Three.js DataTextures (r128 API). */
export function createPbrTexturePack(
  slotId: MaterialSlotId,
  pixels: PbrPixelSet,
  tileable: boolean,
): ProceduralSlotPack {
  const wrap = tileable ? Three.RepeatWrapping : Three.ClampToEdgeWrapping;
  const isCutoutSlot = slotId === 'foliage' || slotId === 'flowers';
  const makeTex = (data: Uint8ClampedArray, isColor: boolean, useCoverageMips = false): Three.DataTexture => {
    const view = new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset, data.byteLength);
    const tex = new Three.DataTexture(view, pixels.size, pixels.size, Three.RGBAFormat);
    tex.colorSpace = isColor ? Three.SRGBColorSpace : Three.NoColorSpace;
    tex.wrapS = wrap;
    tex.wrapT = wrap;
    tex.flipY = !tileable;
    tex.anisotropy = 4;
    if (useCoverageMips && (pixels.size & (pixels.size - 1)) === 0 && pixels.size >= 32) {
      const mips = buildCoveragePreservingMipmaps(view, pixels.size, pixels.size, {
        alphaCutoff: slotId === 'flowers' ? 0.45 : 0.43,
        tileGrid: slotId === 'flowers' ? 4 : 2,
        isSrgb: isColor,
      });
      tex.mipmaps = mips.map(level => ({
        data: level.data,
        width: level.width,
        height: level.height,
      })) as unknown as ImageData[];
      tex.generateMipmaps = false;
    } else {
      tex.generateMipmaps = true;
    }
    tex.minFilter = Three.LinearMipmapLinearFilter;
    tex.magFilter = Three.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  const textures: Record<PbrChannelKey, Three.DataTexture> = {
    albedo: makeTex(pixels.albedo, true, isCutoutSlot),
    normal: makeTex(pixels.normal, false),
    roughness: makeTex(pixels.roughness, false),
    ao: makeTex(pixels.ao, false),
    height: makeTex(pixels.height, false),
  };

  return {
    slotId,
    pixels,
    textures,
    dispose() {
      for (const tex of Object.values(textures)) tex.dispose();
    },
  };
}

/** Ensures every mesh in a group has a uv2 attribute so Three.js aoMap renders properly. */
export function ensureAoUv2(group: Three.Object3D): void {
  group.traverse(object => {
    if (!(object instanceof Three.Mesh)) return;
    const geometry = object.geometry as Three.BufferGeometry | undefined;
    if (!geometry) return;
    const uv = geometry.getAttribute('uv');
    if (uv && !geometry.getAttribute('uv2')) {
      geometry.setAttribute('uv2', uv);
    }
  });
}

/** Renders a PbrPixelSet channel to a canvas for fast UI previews and PNG export. */
export function pixelChannelToCanvas(
  pixels: PbrPixelSet,
  channel: PbrChannelKey,
  flipVertical = false,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = pixels.size;
  canvas.height = pixels.size;
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  const source = pixels[channel];
  const imageData = context.createImageData(pixels.size, pixels.size);
  if (!flipVertical) {
    imageData.data.set(source);
  } else {
    const rowStride = pixels.size * 4;
    for (let y = 0; y < pixels.size; y++) {
      const srcOffset = (pixels.size - 1 - y) * rowStride;
      const dstOffset = y * rowStride;
      imageData.data.set(source.subarray(srcOffset, srcOffset + rowStride), dstOffset);
    }
  }
  context.putImageData(imageData, 0, 0);
  return canvas;
}

/** Renders any Three.js Texture (DataTexture, CanvasTexture, or loaded Image Texture) to a canvas. */
export function textureToCanvas(texture: Three.Texture): HTMLCanvasElement | undefined {
  const image = texture.image as { width?: number; height?: number; data?: ArrayLike<number> } | HTMLImageElement | HTMLCanvasElement | undefined;
  if (!image) return undefined;

  if (image instanceof HTMLCanvasElement) {
    return image;
  }

  const width = image.width ?? 0;
  const height = image.height ?? 0;
  if (width <= 0 || height <= 0) return undefined;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return undefined;

  if (image instanceof HTMLImageElement) {
    context.drawImage(image, 0, 0, width, height);
    return canvas;
  }

  if ('data' in image && image.data) {
    const imageData = context.createImageData(width, height);
    const source = image.data;
    if (source.length === width * height * 4) {
      for (let i = 0; i < source.length; i++) {
        imageData.data[i] = source[i]!;
      }
      context.putImageData(imageData, 0, 0);
      return canvas;
    }
  }

  return undefined;
}

export async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error('Não foi possível codificar a textura em PNG.'));
        return;
      }
      void blob.arrayBuffer().then(buffer => resolve(new Uint8Array(buffer)), reject);
    }, 'image/png');
  });
}

export async function loadCustomTextureFromFile(
  file: File,
  channel: PbrChannelKey,
  tileable: boolean,
): Promise<CustomChannelOverride> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem.'));
    reader.readAsDataURL(file);
  });

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Arquivo de imagem inválido ou não suportado.'));
    img.src = dataUrl;
  });

  const maxSide = 2048;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight, 1));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(image, 0, 0, width, height);
  }

  const texture = new Three.CanvasTexture(canvas);
  const meta = PBR_CHANNEL_LIST.find(item => item.key === channel);
  texture.colorSpace = meta?.isColorData ? Three.SRGBColorSpace : Three.NoColorSpace;
  texture.wrapS = tileable ? Three.RepeatWrapping : Three.ClampToEdgeWrapping;
  texture.wrapT = tileable ? Three.RepeatWrapping : Three.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return {
    texture,
    previewDataUrl: canvas.toDataURL('image/png'),
    fileName: file.name,
    width,
    height,
  };
}

interface MaterialBaseline {
  map: Three.Texture | null;
  normalMap: Three.Texture | null;
  roughnessMap: Three.Texture | null;
  aoMap: Three.Texture | null;
  aoMapIntensity: number;
  colorHex: number;
  roughness: number;
  metalness: number;
  normalScaleX: number;
  normalScaleY: number;
}

export class MaterialOverrideManager {
  private readonly states = new Map<MaterialSlotId, MaterialSlotState>();
  private readonly baselines = new WeakMap<Three.MeshStandardMaterial, MaterialBaseline>();
  private resolution: 512 | 1024 = 512;

  getResolution(): 512 | 1024 {
    return this.resolution;
  }

  setResolution(next: 512 | 1024): void {
    this.resolution = next;
  }

  getState(slotId: MaterialSlotId): MaterialSlotState {
    let existing = this.states.get(slotId);
    if (!existing) {
      existing = {
        id: slotId,
        adjustments: defaultSlotAdjustments(slotId),
        customChannels: {},
      };
      this.states.set(slotId, existing);
    }
    return existing;
  }

  hasCustomChannel(slotId: MaterialSlotId, channel: PbrChannelKey): boolean {
    return Boolean(this.states.get(slotId)?.customChannels[channel]);
  }

  hasAnyCustomization(slotId: MaterialSlotId): boolean {
    const state = this.states.get(slotId);
    if (!state) return false;
    if (Object.keys(state.customChannels).length > 0) return true;
    const def = defaultSlotAdjustments(slotId);
    const adj = state.adjustments;
    return (
      adj.tintColor.toLowerCase() !== def.tintColor.toLowerCase()
      || Math.abs(adj.roughness - def.roughness) > 0.01
      || Math.abs(adj.metalness - def.metalness) > 0.01
      || Math.abs(adj.normalScale - def.normalScale) > 0.01
      || Math.abs(adj.repeat - def.repeat) > 0.01
      || Math.abs(adj.aoIntensity - def.aoIntensity) > 0.01
    );
  }

  setAdjustment<K extends keyof MaterialSlotAdjustments>(
    slotId: MaterialSlotId,
    key: K,
    value: MaterialSlotAdjustments[K],
  ): void {
    const state = this.getState(slotId);
    state.adjustments[key] = value;
  }

  setCustomChannel(slotId: MaterialSlotId, channel: PbrChannelKey, override: CustomChannelOverride): void {
    const state = this.getState(slotId);
    state.customChannels[channel]?.texture.dispose();
    state.customChannels[channel] = override;
  }

  clearCustomChannel(slotId: MaterialSlotId, channel: PbrChannelKey): void {
    const state = this.states.get(slotId);
    if (!state) return;
    state.customChannels[channel]?.texture.dispose();
    delete state.customChannels[channel];
  }

  resetSlot(slotId: MaterialSlotId): void {
    const state = this.states.get(slotId);
    if (!state) return;
    for (const override of Object.values(state.customChannels)) {
      override?.texture.dispose();
    }
    this.states.set(slotId, {
      id: slotId,
      adjustments: defaultSlotAdjustments(slotId),
      customChannels: {},
    });
  }

  resetAll(): void {
    for (const slotId of this.states.keys()) {
      this.resetSlot(slotId);
    }
  }

  /**
   * Applies active custom textures and real-time PBR adjustments directly onto
   * live meshes inside a Three.js Group without rebuilding geometry.
   * Preserves each material's generator-assigned baseline so untextured stylized
   * modes (Cartoon, Low-Poly, Voxel, Toon, 3D corollas) never receive cutout atlases.
   */
  applyToGroup(
    group: Three.Object3D,
    _proceduralPacks: Partial<Record<MaterialSlotId, ProceduralSlotPack>>,
  ): void {
    ensureAoUv2(group);
    group.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      const slotId = resolveMeshSlotId(object.name);
      if (!slotId) return;
      const state = this.states.get(slotId);
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!(material instanceof Three.MeshStandardMaterial)) continue;

        let baseline = this.baselines.get(material);
        if (!baseline) {
          baseline = {
            map: material.map,
            normalMap: material.normalMap,
            roughnessMap: material.roughnessMap,
            aoMap: material.aoMap,
            aoMapIntensity: material.aoMapIntensity,
            colorHex: material.color.getHex(),
            roughness: material.roughness,
            metalness: material.metalness,
            normalScaleX: material.normalScale.x,
            normalScaleY: material.normalScale.y,
          };
          this.baselines.set(material, baseline);
        }

        if (!state) continue;

        const def = defaultSlotAdjustments(slotId);
        const adj = state.adjustments;
        const customs = state.customChannels;

        material.map = customs.albedo?.texture ?? baseline.map;
        material.normalMap = customs.normal?.texture ?? baseline.normalMap;
        material.roughnessMap = customs.roughness?.texture ?? baseline.roughnessMap;
        material.aoMap = customs.ao?.texture ?? baseline.aoMap;
        if (material.aoMap) {
          material.aoMapIntensity =
            Math.abs(adj.aoIntensity - def.aoIntensity) > 0.01 ? adj.aoIntensity : baseline.aoMapIntensity;
        }

        if (adj.tintColor.toLowerCase() !== def.tintColor.toLowerCase()) {
          material.color.set(adj.tintColor).convertSRGBToLinear();
        } else {
          material.color.setHex(baseline.colorHex);
        }

        material.roughness =
          Math.abs(adj.roughness - def.roughness) > 0.01 ? adj.roughness : baseline.roughness;
        material.metalness =
          Math.abs(adj.metalness - def.metalness) > 0.01 ? adj.metalness : baseline.metalness;

        if (Math.abs(adj.normalScale - def.normalScale) > 0.01) {
          material.normalScale.set(adj.normalScale, adj.normalScale);
        } else {
          material.normalScale.set(baseline.normalScaleX, baseline.normalScaleY);
        }

        if (Math.abs(adj.repeat - 1) > 0.01) {
          for (const tex of [material.map, material.normalMap, material.roughnessMap, material.aoMap]) {
            if (tex) {
              tex.wrapS = Three.RepeatWrapping;
              tex.wrapT = Three.RepeatWrapping;
              tex.repeat.set(adj.repeat, adj.repeat);
              tex.needsUpdate = true;
            }
          }
        }
        material.needsUpdate = true;
      }
    });
  }

  /**
   * Swaps freshly generated procedural PBR textures and optional roughness directly onto
   * existing meshes in place without rebuilding any BufferGeometry or PlantGraph (FG-039).
   */
  refreshProceduralMaterialsLive(
    group: Three.Object3D,
    nextPacks: Partial<Record<MaterialSlotId, ProceduralSlotPack>>,
    roughnessBySlot?: Partial<Record<MaterialSlotId, number>>,
  ): boolean {
    let updatedAny = false;
    group.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      const slotId = resolveMeshSlotId(object.name);
      if (!slotId) return;
      const pack = nextPacks[slotId];
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!(material instanceof Three.MeshStandardMaterial)) continue;

        let baseline = this.baselines.get(material);
        if (!baseline) {
          baseline = {
            map: material.map,
            normalMap: material.normalMap,
            roughnessMap: material.roughnessMap,
            aoMap: material.aoMap,
            aoMapIntensity: material.aoMapIntensity,
            colorHex: material.color.getHex(),
            roughness: material.roughness,
            metalness: material.metalness,
            normalScaleX: material.normalScale.x,
            normalScaleY: material.normalScale.y,
          };
          this.baselines.set(material, baseline);
        }

        if (pack && baseline.map) {
          baseline.map = pack.textures.albedo;
          if (baseline.normalMap) baseline.normalMap = pack.textures.normal;
          if (baseline.roughnessMap) baseline.roughnessMap = pack.textures.roughness;
          if (baseline.aoMap) baseline.aoMap = pack.textures.ao;
          if (object.customDepthMaterial instanceof Three.MeshDepthMaterial && object.customDepthMaterial.map) {
            object.customDepthMaterial.map = pack.textures.albedo;
            object.customDepthMaterial.needsUpdate = true;
          }
          updatedAny = true;
        }

        const nextRoughness = roughnessBySlot?.[slotId];
        if (nextRoughness !== undefined) {
          baseline.roughness = nextRoughness;
          updatedAny = true;
        }
      }
    });

    if (updatedAny) {
      this.applyToGroup(group, nextPacks);
    }
    return updatedAny;
  }

  dispose(): void {
    for (const state of this.states.values()) {
      for (const override of Object.values(state.customChannels)) {
        override?.texture.dispose();
      }
    }
    this.states.clear();
  }
}

export function resolveMeshSlotId(meshName: string): MaterialSlotId | undefined {
  const lower = meshName.toLowerCase();
  if (lower === 'surface') return 'surface';
  if (lower === 'soil') return 'soil';
  if (lower === 'petals') return 'petals';
  if (lower.includes('bark') || lower.includes('wood') || lower.includes('trunk')) return 'bark';
  if (lower.includes('corolla')) return 'corollas';
  if (lower.includes('flower') || lower.includes('petal') || lower.includes('bloom')) return 'flowers';
  if (lower.includes('foliage') || lower.includes('leaf') || lower.includes('leaves') || lower.includes('crown')) return 'foliage';
  return undefined;
}

export interface StudioMaterialSnapshot {
  slotId: MaterialSlotId;
  meta: MaterialSlotMeta;
  pixels?: PbrPixelSet;
  liveMaterial?: Three.MeshStandardMaterial;
}

/**
 * Packages one or all active material slots (all 5 PBR channels + materials.json manifest)
 * into a single downloadable ZIP archive.
 */
export async function buildMaterialsZipBundle(
  assetName: string,
  slots: readonly StudioMaterialSnapshot[],
  overrides: MaterialOverrideManager,
): Promise<Uint8Array> {
  const entries: ZipEntry[] = [];
  const manifestMaterials: Record<string, unknown> = {};

  for (const slot of slots) {
    const state = overrides.getState(slot.slotId);
    const folder = slot.slotId;
    const files: Record<string, string> = {};

    for (const channel of PBR_CHANNEL_LIST) {
      const custom = state.customChannels[channel.key];
      let canvas: HTMLCanvasElement | undefined;
      if (custom) {
        canvas = textureToCanvas(custom.texture);
      } else if (slot.pixels) {
        canvas = pixelChannelToCanvas(slot.pixels, channel.key, false);
      } else if (slot.liveMaterial) {
        const map =
          channel.key === 'albedo'
            ? slot.liveMaterial.map
            : channel.key === 'normal'
              ? slot.liveMaterial.normalMap
              : channel.key === 'roughness'
                ? slot.liveMaterial.roughnessMap
                : channel.key === 'ao'
                  ? slot.liveMaterial.aoMap
                  : null;
        if (map) canvas = textureToCanvas(map);
      }

      if (!canvas) continue;
      const bytes = await canvasToPngBytes(canvas);
      const filePath = `${folder}/${assetName}-${slot.slotId}-${channel.filenameSuffix}.png`;
      entries.push({ name: filePath, data: bytes });
      files[channel.key] = filePath;
    }

    manifestMaterials[slot.slotId] = {
      label: slot.meta.label,
      source: overrides.hasAnyCustomization(slot.slotId) ? 'custom' : 'procedural',
      adjustments: state.adjustments,
      maps: files,
    };
  }

  const manifestJson = JSON.stringify(
    {
      generator: 'Flora Gen Material Studio',
      asset: assetName,
      resolution: overrides.getResolution(),
      exportedAt: new Date().toISOString(),
      materials: manifestMaterials,
    },
    null,
    2,
  );
  entries.push({ name: 'materials.json', data: new TextEncoder().encode(`${manifestJson}\n`) });

  return createZipArchive(entries);
}
