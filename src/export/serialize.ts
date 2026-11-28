import * as Three from 'three';
import { isAssetMesh } from '../building/parts';
import type { BuildingParameters } from '../model/parameters';
import type { PresetName } from '../model/presets';
import type { ShaderSettings } from '../model/settings';

export function serializeRecipe(parameters: BuildingParameters, shader: ShaderSettings) {
  return JSON.stringify({
    // Legacy building-recipe identifier, kept so old recipes round-trip unchanged.
    generator: 'PolyCraft Studio',
    category: 'Houses & Buildings',
    shader,
    params: serializeRecipeParameters(parameters),
  }, null, 2);
}

// Preserve the field names used by recipes exported before the TypeScript refactor.
const recipeFieldNames = new Map<string, string>(Object.entries({
  hasArchitecturalDetails: 'hasArchDetails',
  hasAirConditioningUnits: 'hasAcUnits',
  windowColumns: 'windowCols',
  doorPosition: 'doorPos',
} satisfies Partial<Record<keyof BuildingParameters, string>>));

function serializeRecipeParameters(parameters: BuildingParameters) {
  return Object.fromEntries(
    Object.entries(parameters).map(([name, value]) => [recipeFieldNames.get(name) ?? name, value]),
  );
}

export function serializeWavefrontObject(building: Three.Group, preset: PresetName, generatedAt: Date) {
  const lines = [
    '# PolyCraft Studio - Modular Low-Poly Cartoon Asset',
    `# Preset: ${preset} | Generated: ${generatedAt.toISOString()}`,
    '',
  ];
  const vertex = new Three.Vector3();
  let vertexOffset = 1;
  building.updateMatrixWorld(true);

  building.traverse(object => {
    if (!isAssetMesh(object)) return;
    const positions = object.geometry.getAttribute('position');
    if (!positions) return;
    lines.push(`o ${object.name || 'Part'}`);
    for (let vertexIndex = 0; vertexIndex < positions.count; vertexIndex++) {
      vertex.set(positions.getX(vertexIndex), positions.getY(vertexIndex), positions.getZ(vertexIndex));
      vertex.applyMatrix4(object.matrixWorld);
      lines.push(`v ${vertex.x.toFixed(4)} ${vertex.y.toFixed(4)} ${vertex.z.toFixed(4)}`);
    }
    appendFaces(lines, object.geometry, positions.count, vertexOffset);
    vertexOffset += positions.count;
  });

  return lines.join('\n') + '\n';
}

function appendFaces(lines: string[], geometry: Three.BufferGeometry, vertexCount: number, vertexOffset: number) {
  const indices = geometry.index;
  const faceVertexCount = indices?.count ?? vertexCount;
  for (let firstIndex = 0; firstIndex < faceVertexCount; firstIndex += 3) {
    const first = (indices?.getX(firstIndex) ?? firstIndex) + vertexOffset;
    const second = (indices?.getX(firstIndex + 1) ?? firstIndex + 1) + vertexOffset;
    const third = (indices?.getX(firstIndex + 2) ?? firstIndex + 2) + vertexOffset;
    lines.push(`f ${first} ${second} ${third}`);
  }
}
