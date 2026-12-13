/**
 * Strict binary glTF 2.0 (GLB) structural validator (FG-066).
 * Validates binary framing, chunks, accessors, bufferViews, meshes, materials, textures, and bounds.
 */

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_VERSION = 2;
const CHUNK_TYPE_JSON = 0x4e4f534a; // "JSON"
const CHUNK_TYPE_BIN = 0x004e4942; // "BIN\0"

const COMPONENT_BYTE_SIZES: Readonly<Record<number, number>> = {
  5120: 1, // BYTE
  5121: 1, // UNSIGNED_BYTE
  5122: 2, // SHORT
  5123: 2, // UNSIGNED_SHORT
  5125: 4, // UNSIGNED_INT
  5126: 4, // FLOAT
};

const ACCESSOR_TYPE_COMPONENTS: Readonly<Record<string, number>> = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

interface GltfBuffer {
  byteLength?: number;
}

interface GltfBufferView {
  buffer?: number;
  byteOffset?: number;
  byteLength?: number;
  byteStride?: number;
}

interface GltfAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType?: number;
  count?: number;
  type?: string;
  min?: number[];
  max?: number[];
}

interface GltfPrimitive {
  attributes?: Record<string, number>;
  indices?: number;
  material?: number;
}

interface GltfMesh {
  name?: string;
  primitives?: GltfPrimitive[];
}

interface GltfTexture {
  source?: number;
  sampler?: number;
}

interface GltfImage {
  bufferView?: number;
  mimeType?: string;
  uri?: string;
}

interface GltfDocument {
  asset?: { version?: string; generator?: string };
  buffers?: GltfBuffer[];
  bufferViews?: GltfBufferView[];
  accessors?: GltfAccessor[];
  meshes?: GltfMesh[];
  nodes?: unknown[];
  materials?: unknown[];
  textures?: GltfTexture[];
  images?: GltfImage[];
}

export interface GlbBoundsSummary {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  readonly dimensions: readonly [number, number, number];
}

export interface GlbValidationReport {
  readonly valid: boolean;
  readonly byteLength: number;
  readonly meshCount: number;
  readonly primitiveCount: number;
  readonly materialCount: number;
  readonly textureCount: number;
  readonly imageCount: number;
  readonly bounds?: GlbBoundsSummary;
  readonly errors: readonly string[];
}

function validateAccessorsAndViews(
  doc: GltfDocument,
  binChunkLength: number,
  errors: string[],
): void {
  const buffers = doc.buffers ?? [];
  const bufferViews = doc.bufferViews ?? [];
  const accessors = doc.accessors ?? [];

  if (buffers.length > 0) {
    const primaryLength = buffers[0]?.byteLength ?? -1;
    if (!Number.isInteger(primaryLength) || primaryLength < 0) {
      errors.push('buffers[0].byteLength inválido.');
    } else if (binChunkLength < primaryLength || binChunkLength - primaryLength > 3) {
      errors.push(
        `Tamanho do chunk BIN (${binChunkLength}) diverge de buffers[0].byteLength (${primaryLength}).`,
      );
    }
  }

  bufferViews.forEach((view, index) => {
    const bufferIndex = view.buffer ?? -1;
    const targetBuffer = buffers[bufferIndex];
    if (!targetBuffer || typeof targetBuffer.byteLength !== 'number') {
      errors.push(`bufferViews[${index}] referencia buffer inexistente (${bufferIndex}).`);
      return;
    }
    const offset = view.byteOffset ?? 0;
    const length = view.byteLength ?? -1;
    if (offset < 0 || length <= 0 || offset + length > targetBuffer.byteLength) {
      errors.push(`bufferViews[${index}] excede os limites do buffer (${offset}+${length} > ${targetBuffer.byteLength}).`);
    }
  });

  accessors.forEach((accessor, index) => {
    const componentSize = COMPONENT_BYTE_SIZES[accessor.componentType ?? -1];
    const componentCount = ACCESSOR_TYPE_COMPONENTS[accessor.type ?? ''];
    const count = accessor.count ?? 0;

    if (!componentSize) {
      errors.push(`accessors[${index}] possui componentType inválido (${accessor.componentType}).`);
      return;
    }
    if (!componentCount) {
      errors.push(`accessors[${index}] possui type inválido (${accessor.type}).`);
      return;
    }
    if (!Number.isInteger(count) || count <= 0) {
      errors.push(`accessors[${index}] possui count inválido (${count}).`);
      return;
    }

    if (accessor.bufferView !== undefined) {
      const view = bufferViews[accessor.bufferView];
      if (!view || typeof view.byteLength !== 'number') {
        errors.push(`accessors[${index}] referencia bufferView inexistente (${accessor.bufferView}).`);
      } else {
        const offset = accessor.byteOffset ?? 0;
        const elementBytes = componentSize * componentCount;
        const stride = view.byteStride ?? elementBytes;
        const requiredBytes = offset + (count - 1) * stride + elementBytes;
        if (offset < 0 || requiredBytes > view.byteLength) {
          errors.push(`accessors[${index}] excede bufferView[${accessor.bufferView}] (${requiredBytes} > ${view.byteLength}).`);
        }
      }
    }

    for (const boundKey of ['min', 'max'] as const) {
      const values = accessor[boundKey];
      if (!values) continue;
      if (values.length !== componentCount || values.some(value => !Number.isFinite(value))) {
        errors.push(`accessors[${index}].${boundKey} contém valores inválidos ou não finitos.`);
      }
    }
  });
}

function validateMeshesAndTextures(
  doc: GltfDocument,
  errors: string[],
): { primitiveCount: number; bounds?: GlbBoundsSummary } {
  const accessors = doc.accessors ?? [];
  const meshes = doc.meshes ?? [];
  const materials = doc.materials ?? [];
  const textures = doc.textures ?? [];
  const images = doc.images ?? [];
  const bufferViews = doc.bufferViews ?? [];

  let primitiveCount = 0;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  if (meshes.length === 0) {
    errors.push('Documento glTF não contém nenhuma malha em meshes[].');
  }

  meshes.forEach((mesh, meshIndex) => {
    const primitives = mesh.primitives ?? [];
    if (primitives.length === 0) {
      errors.push(`meshes[${meshIndex}] não possui primitivas.`);
      return;
    }
    primitives.forEach((primitive, primitiveIndex) => {
      primitiveCount += 1;
      const positionAccessorIndex = primitive.attributes?.POSITION;
      if (positionAccessorIndex === undefined || !accessors[positionAccessorIndex]) {
        errors.push(`meshes[${meshIndex}].primitives[${primitiveIndex}] sem atributo POSITION válido.`);
      } else {
        const positionAccessor = accessors[positionAccessorIndex]!;
        if (positionAccessor.type !== 'VEC3') {
          errors.push(`POSITION em meshes[${meshIndex}].primitives[${primitiveIndex}] não é VEC3.`);
        }
        if (positionAccessor.min && positionAccessor.max && positionAccessor.min.length === 3 && positionAccessor.max.length === 3) {
          minX = Math.min(minX, positionAccessor.min[0]!);
          minY = Math.min(minY, positionAccessor.min[1]!);
          minZ = Math.min(minZ, positionAccessor.min[2]!);
          maxX = Math.max(maxX, positionAccessor.max[0]!);
          maxY = Math.max(maxY, positionAccessor.max[1]!);
          maxZ = Math.max(maxZ, positionAccessor.max[2]!);
        }
      }

      if (primitive.indices !== undefined && !accessors[primitive.indices]) {
        errors.push(`meshes[${meshIndex}].primitives[${primitiveIndex}] referencia indices inexistente (${primitive.indices}).`);
      }
      if (primitive.material !== undefined && !materials[primitive.material]) {
        errors.push(`meshes[${meshIndex}].primitives[${primitiveIndex}] referencia material inexistente (${primitive.material}).`);
      }
    });
  });

  textures.forEach((texture, index) => {
    if (texture.source !== undefined && !images[texture.source]) {
      errors.push(`textures[${index}] referencia image inexistente (${texture.source}).`);
    }
  });

  images.forEach((image, index) => {
    if (image.bufferView !== undefined && !bufferViews[image.bufferView]) {
      errors.push(`images[${index}] referencia bufferView inexistente (${image.bufferView}).`);
    }
  });

  const bounds: GlbBoundsSummary | undefined = Number.isFinite(minX)
    ? {
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ],
        dimensions: [maxX - minX, maxY - minY, maxZ - minZ],
      }
    : undefined;

  return { primitiveCount, bounds };
}

/** Validates a binary GLB buffer against core glTF 2.0 structural invariants. */
export function validateGlbBuffer(buffer: ArrayBuffer): GlbValidationReport {
  const errors: string[] = [];
  if (buffer.byteLength < 20) {
    return {
      valid: false,
      byteLength: buffer.byteLength,
      meshCount: 0,
      primitiveCount: 0,
      materialCount: 0,
      textureCount: 0,
      imageCount: 0,
      errors: ['Arquivo GLB truncado (< 20 bytes).'],
    };
  }

  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const declaredLength = view.getUint32(8, true);

  if (magic !== GLB_MAGIC) errors.push('Cabeçalho GLB inválido (magic diferente de "glTF").');
  if (version !== GLB_VERSION) errors.push(`Versão GLB não suportada: ${version}.`);
  if (declaredLength !== buffer.byteLength) {
    errors.push(`Tamanho declarado no cabeçalho (${declaredLength}) difere do buffer (${buffer.byteLength}).`);
  }
  if (buffer.byteLength % 4 !== 0) {
    errors.push('Tamanho total do GLB não está alinhado a 4 bytes.');
  }

  const jsonChunkLength = view.getUint32(12, true);
  const jsonChunkType = view.getUint32(16, true);
  if (jsonChunkType !== CHUNK_TYPE_JSON) {
    errors.push('Primeiro chunk do GLB não é JSON.');
  }
  if (jsonChunkLength % 4 !== 0 || 20 + jsonChunkLength > buffer.byteLength) {
    errors.push('Chunk JSON desalinhado ou fora dos limites do buffer.');
  }

  if (errors.length > 0) {
    return {
      valid: false,
      byteLength: buffer.byteLength,
      meshCount: 0,
      primitiveCount: 0,
      materialCount: 0,
      textureCount: 0,
      imageCount: 0,
      errors,
    };
  }

  let doc: GltfDocument;
  try {
    const jsonBytes = new Uint8Array(buffer, 20, jsonChunkLength);
    doc = JSON.parse(new TextDecoder().decode(jsonBytes)) as GltfDocument;
  } catch {
    return {
      valid: false,
      byteLength: buffer.byteLength,
      meshCount: 0,
      primitiveCount: 0,
      materialCount: 0,
      textureCount: 0,
      imageCount: 0,
      errors: ['Chunk JSON do GLB contém JSON malformado.'],
    };
  }

  if (doc.asset?.version !== '2.0') {
    errors.push(`asset.version esperado "2.0", recebido "${String(doc.asset?.version ?? 'ausente')}".`);
  }

  let binChunkLength = 0;
  const binOffset = 20 + jsonChunkLength;
  if (binOffset < buffer.byteLength) {
    if (binOffset + 8 > buffer.byteLength) {
      errors.push('Cabeçalho do chunk BIN truncado.');
    } else {
      binChunkLength = view.getUint32(binOffset, true);
      const binType = view.getUint32(binOffset + 4, true);
      if (binType !== CHUNK_TYPE_BIN) {
        errors.push('Segundo chunk do GLB não é BIN.');
      }
      if (binChunkLength % 4 !== 0 || binOffset + 8 + binChunkLength > buffer.byteLength) {
        errors.push('Chunk BIN desalinhado ou fora dos limites do arquivo.');
      }
    }
  }

  validateAccessorsAndViews(doc, binChunkLength, errors);
  const { primitiveCount, bounds } = validateMeshesAndTextures(doc, errors);

  return {
    valid: errors.length === 0,
    byteLength: buffer.byteLength,
    meshCount: doc.meshes?.length ?? 0,
    primitiveCount,
    materialCount: doc.materials?.length ?? 0,
    textureCount: doc.textures?.length ?? 0,
    imageCount: doc.images?.length ?? 0,
    ...(bounds ? { bounds } : {}),
    errors,
  };
}
