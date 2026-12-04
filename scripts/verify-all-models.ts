/* One-off verification: every one of the 72 catalog models generates geometry. */
import * as Three from 'three';
import { createAquaticRecipe, aquaticSpecies } from '../src/model/assets/aquatic';
import { createBoxwoodRecipe, createShrubRecipe, shrubTypes } from '../src/model/assets/shrub';
import { createTreeRecipe, ornamentalPresets, treeSpecies } from '../src/model/assets/tree';
import { createNaturePropRecipe, naturePropVariants } from '../src/model/assets/nature-prop';
import { generateAquaticAsset } from '../src/generators/vegetation/aquatic-asset';
import { generateDeciduousTree } from '../src/generators/vegetation/deciduous-tree';
import { generateShrubGeometry } from '../src/generators/vegetation/shrub';
import { generateNaturePropBuffers } from '../src/generators/props/nature-prop-mesh';

function countTriangles(value: unknown): number {
  if (value && typeof value === 'object' && 'triangles' in value && typeof (value as { triangles: unknown }).triangles === 'number') {
    return (value as { triangles: number }).triangles;
  }
  if (value && typeof value === 'object' && 'group' in value && (value as { group: unknown }).group instanceof Three.Group) {
    let total = 0;
    ((value as { group: Three.Group }).group).traverse(object => {
      if (object instanceof Three.Mesh) {
        const geometry = object.geometry as Three.BufferGeometry;
        const index = geometry.index;
        total += index ? index.count / 3 : (geometry.getAttribute('position')?.count ?? 0) / 3;
      }
    });
    return total;
  }
  if (Array.isArray(value)) {
    return value.reduce((sum, entry) => {
      if (entry && typeof entry === 'object' && 'indices' in entry && Array.isArray((entry as { indices: unknown }).indices)) {
        return sum + ((entry as { indices: unknown[] }).indices.length / 3);
      }
      if (entry && typeof entry === 'object' && 'geometry' in entry) {
        const geometry = (entry as { geometry: Three.BufferGeometry }).geometry;
        const index = geometry.index;
        return sum + (index ? index.count / 3 : (geometry.getAttribute('position')?.count ?? 0) / 3);
      }
      return sum;
    }, 0);
  }
  return -1;
}

const failures: string[] = [];
let generated = 0;

function check(label: string, make: () => unknown): void {
  try {
    const result = make();
    const tris = countTriangles(result);
    if (!(tris > 0)) throw new Error(`no triangles (counted ${tris})`);
    generated++;
  } catch (error) {
    failures.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

for (const species of treeSpecies) {
  check(`tree/${species}`, () => generateDeciduousTree({ ...createTreeRecipe(species), generatorVersion: 2 }));
}
for (const preset of ornamentalPresets) {
  check(`tree-ornamental/${preset}`, () => {
    const base = createTreeRecipe('oak');
    // Ornamental presets require generator V4+ (see legacy-recipe-matrix.test.ts).
    return generateDeciduousTree({ ...base, generatorVersion: 4, parameters: { ...base.parameters, ornamental: preset, bloomStage: 'bloom' } });
  });
}
for (const type of shrubTypes) {
  check(`shrub/${type}`, () => generateShrubGeometry(createShrubRecipe(type)));
}
check('shrub/boxwood', () => generateShrubGeometry(createBoxwoodRecipe()));
for (const species of aquaticSpecies) {
  check(`aquatic/${species}`, () => generateAquaticAsset(createAquaticRecipe(species)));
}
for (const variant of naturePropVariants) {
  check(`nature-prop/${variant}`, () => generateNaturePropBuffers(createNaturePropRecipe(variant)));
}

console.log(`generated: ${generated}/72`);
if (failures.length > 0) {
  console.log(`FAILURES (${failures.length}):`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
} else {
  console.log('ALL 72 MODELS GENERATE');
}
