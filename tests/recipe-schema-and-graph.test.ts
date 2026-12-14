import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computePlantGraphBounds,
  summarizePlantGraph,
  validatePlantGraph,
} from '../src/core/botany/plant-graph';
import type { PlantGraph } from '../src/core/botany/plant-graph';
import {
  createDeterministicNodeId,
  createStageRandom,
  deriveStageSeed,
} from '../src/core/random';
import { StageProfiler, computePercentile } from '../src/core/telemetry/stage-profiler';
import {
  adaptShrubRecipeToPlantGraph,
  adaptTreeRecipeToPlantGraph,
} from '../src/generators/vegetation/plant-graph-adapters';
import { createAquaticRecipe } from '../src/model/assets/aquatic';
import { createMapCompositionRecipe } from '../src/model/assets/biome-composer';
import { createNaturePropRecipe } from '../src/model/assets/nature-prop';
import {
  BOTANICAL_PALETTES,
  applyPaletteToPropRecipe,
  applyPaletteToShrubRecipe,
  applyPaletteToTreeRecipe,
  findBotanicalPalette,
  isAppearanceOnlyPropChange,
  isAppearanceOnlyShrubChange,
  isAppearanceOnlyTreeChange,
} from '../src/model/assets/palette-library';
import {
  CURRENT_RECIPE_SCHEMA_VERSION,
  formatMigrationStatus,
  migrateAndParseAnyRecipe,
  migrateAndParseNaturePropRecipe,
  migrateAndParseShrubRecipe,
  migrateAndParseTreeRecipe,
  serializeCanonicalRecipe,
} from '../src/model/assets/recipe-schema';
import {
  createBotanicalShrubRecipe,
  createBoxwoodRecipe,
  createShrubRecipe,
} from '../src/model/assets/shrub';
import { createTreeRecipe } from '../src/model/assets/tree';
import type { TreeRecipe } from '../src/model/assets/tree';

test('FG-014: canonical recipe schema v2 round-trips all 5 asset families cleanly', () => {
  const recipes = [
    createTreeRecipe('oak', 'FG-TEST-TREE'),
    createBotanicalShrubRecipe('azalea', 'FG-TEST-SHRUB', 'stylized'),
    createAquaticRecipe('victoria', 'FG-TEST-AQUATIC'),
    createNaturePropRecipe('sunflower', 'FG-TEST-PROP', 'stylized'),
    createMapCompositionRecipe('flower-garden', 'FG-TEST-MAP'),
  ] as const;

  for (const recipe of recipes) {
    const serialized = serializeCanonicalRecipe(recipe);
    const parsed = migrateAndParseAnyRecipe(JSON.parse(serialized) as unknown);
    assert.equal(parsed.schemaVersion, CURRENT_RECIPE_SCHEMA_VERSION);
    assert.equal(parsed.sourceSchemaVersion, CURRENT_RECIPE_SCHEMA_VERSION);
    assert.equal(parsed.migrated, false);
    assert.deepEqual(parsed.recipe, recipe);
  }
});

test('FG-014: legacy unversioned recipes and removed visual styles migrate with clear notes', () => {
  const legacyTreeRaw = {
    ...createTreeRecipe('maple', 'LEGACY-VOXEL-01'),
    generatorVersion: 8,
    style: 'voxel',
    styleOptions: { voxelSize: 0.14 },
  };
  const migratedTree = migrateAndParseTreeRecipe(legacyTreeRaw);
  assert.equal(migratedTree.migrated, true);
  assert.equal(migratedTree.sourceSchemaVersion, 1);
  assert.equal(migratedTree.recipe.style, 'faceted');
  assert.equal(migratedTree.recipe.styleOptions, undefined);
  assert.ok(formatMigrationStatus(migratedTree).includes('voxel → faceted'));

  const legacyToonTree = migrateAndParseTreeRecipe({
    ...createTreeRecipe('oak', 'LEGACY-TOON-01'),
    generatorVersion: 6,
    style: 'toon',
  });
  assert.equal(legacyToonTree.recipe.style, 'cartoon');
  assert.equal(legacyToonTree.recipe.generatorVersion, 10);

  const legacyShrub = migrateAndParseShrubRecipe({
    ...createBoxwoodRecipe('LEGACY-BOX-01'),
    style: 'retro-ps1',
  });
  assert.equal(legacyShrub.migrated, true);
  assert.equal(legacyShrub.recipe.style, 'stylized');

  const legacyProp = migrateAndParseNaturePropRecipe({
    ...createNaturePropRecipe('rose', 'LEGACY-ROSE-01'),
    style: 'hand-painted',
  });
  assert.equal(legacyProp.migrated, true);
  assert.equal(legacyProp.recipe.style, 'stylized');

  assert.throws(
    () =>
      migrateAndParseNaturePropRecipe({
        generatorId: 'nature-prop',
        generatorVersion: 1,
        category: 'rocks',
        style: 'stylized',
        seed: 'BAD-ROCK',
        lod: 0,
        parameters: {},
      }),
    /rocks.*removida/i,
  );

  assert.throws(
    () => migrateAndParseAnyRecipe({ schemaVersion: 99, recipe: createTreeRecipe('oak') }),
    /não suportada/i,
  );
});

test('legacy bundled multi-species nature-prop and map recipes migrate cleanly to standalone single-species variants', () => {
  const cases: readonly [string, string, string | undefined, string, string | undefined][] = [
    ['fruits', 'pomegranate-avocado-persimmon', 'avocado-persimmon-duo', 'avocado', 'hass-avocado'],
    ['fruits', 'pomegranate-avocado-persimmon', 'pomegranate-loaded', 'pomegranate', 'ruby-wonderful'],
    ['fruits', 'pomegranate-avocado-persimmon', undefined, 'pomegranate', 'ruby-wonderful'],
    ['fruits', 'melon-vine', 'cantaloupe-netted', 'melon', 'netted-cantaloupe'],
    ['fruits', 'melon-vine', 'classic-melon-trio', 'watermelon', 'crimson-sweet-striped'],
    ['fruits', 'tropical-orchard', 'tropical-quartet', 'cashew', 'red-cashew'],
    ['fruits', 'tropical-orchard', 'pitanga-acerola-bush', 'pitanga', 'ruby-pitanga'],
    ['fruits', 'tropical-orchard', 'coconut-palm', 'dwarf-coconut', 'green-dwarf-coconut'],
    ['fruits', 'berry-bush', 'raspberry-cane', 'raspberry', 'red-raspberry'],
    ['fruits', 'berry-bush', 'blueberry-cluster', 'blueberry', 'highbush-blueberry'],
    ['vegetables', 'broccoli-cauliflower', 'purple-cauliflower', 'cauliflower', 'purple-cauliflower'],
    ['vegetables', 'root-vegetables', 'onion-garlic-bulbs', 'onion', 'copper-yellow-onion'],
    ['herbs', 'sage-bay', 'bay-laurel', 'bay-laurel', 'bay-laurel-classic'],
    ['herbs', 'ginger-turmeric', 'golden-turmeric', 'turmeric', 'golden-turmeric'],
    ['flowers', 'aloe-agave', 'agave-americana-blue', 'agave', 'agave-americana-blue'],
    ['flowers', 'rosette-succulent', 'sedum-burrito-arrangement', 'sedum', 'sedum-burrito-blue'],
    ['grasses', 'cattail', 'marsh-rush-papyrus', 'papyrus', 'marsh-rush-papyrus'],
    ['wild-flora', 'water-lily', 'victoria', 'victoria-regia', 'victoria-amazonica'],
  ];

  for (const [category, oldVariant, oldSubType, expectedVariant, expectedSubType] of cases) {
    const base = createNaturePropRecipe(expectedVariant as never, 'LEGACY-SPLIT-01');
    const raw = {
      ...base,
      category,
      parameters: {
        ...base.parameters,
        variant: oldVariant,
        ...(oldSubType ? { subType: oldSubType } : {}),
      },
    };
    const migrated = migrateAndParseNaturePropRecipe(raw);
    assert.equal(migrated.migrated, true, `${oldVariant}/${oldSubType ?? ''} should report migrated`);
    assert.equal(migrated.recipe.parameters.variant, expectedVariant);
    if (expectedSubType) {
      assert.equal(migrated.recipe.parameters.subType, expectedSubType);
    }
  }

  // Legacy Biome Composer recipe referencing bundled prop variants migrates transparently
  const mapBase = createMapCompositionRecipe('flower-garden', 'LEGACY-MAP-01');
  const rawMap = {
    ...mapBase,
    placements: [
      {
        ...mapBase.placements[0]!,
        id: 1,
        asset: { kind: 'prop', variant: 'berry-bush', subType: 'blueberry-cluster' },
      },
      {
        ...mapBase.placements[0]!,
        id: 2,
        asset: { kind: 'prop', variant: 'parsley-coriander', subType: 'coriander-cilantro' },
      },
    ],
  };
  const migratedMap = migrateAndParseAnyRecipe(rawMap);
  assert.equal(migratedMap.migrated, true);
  if (!('schema' in migratedMap.recipe) || migratedMap.recipe.schema !== 'flora-gen-map') {
    throw new Error('Expected flora-gen-map recipe');
  }
  assert.deepEqual(migratedMap.recipe.placements[0]!.asset, {
    kind: 'prop',
    variant: 'blueberry',
    subType: 'highbush-blueberry',
  });
  assert.deepEqual(migratedMap.recipe.placements[1]!.asset, {
    kind: 'prop',
    variant: 'coriander',
    subType: 'blooming-umbel-coriander',
  });
});

test('FG-015: isolated stage and node sub-seeds stay deterministic and independent', () => {
  const rootSeed = 'FG-SUBSEED-001';
  const branchId = createDeterministicNodeId(createDeterministicNodeId(null, 'trunk', 0), 'branch', 2);
  assert.equal(branchId, 'trunk:0/branch:2');

  const firstBranchStream = createStageRandom(rootSeed, 'branches', branchId);
  const secondBranchStream = createStageRandom(rootSeed, 'branches', branchId);
  const paletteStream = createStageRandom(rootSeed, 'palette', branchId);

  const seqA = [firstBranchStream(), firstBranchStream(), firstBranchStream()];
  const seqB = [secondBranchStream(), secondBranchStream(), secondBranchStream()];
  const seqPalette = [paletteStream(), paletteStream(), paletteStream()];

  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqPalette);
  assert.notEqual(
    deriveStageSeed(rootSeed, 'branches', 'trunk:0/branch:1'),
    deriveStageSeed(rootSeed, 'branches', 'trunk:0/branch:2'),
  );
});

test('FG-016 & FG-017: PlantGraph adapters validate across trees and shrubs and ignore color edits', () => {
  const oakBase = createTreeRecipe('oak', 'FG-GRAPH-OAK');
  const oakGraph = adaptTreeRecipeToPlantGraph(oakBase);
  const oakValidation = validatePlantGraph(oakGraph);
  assert.equal(oakValidation.valid, true, oakValidation.errors.join('; '));

  const oakSummary = summarizePlantGraph(oakGraph);
  assert.ok(oakSummary.axisCount >= 10);
  assert.ok(oakSummary.organCountsByKind.leaf > 0);
  assert.ok(oakSummary.bounds.dimensions[1] > 3);

  // Recoloring via palette or custom hex MUST NOT alter structural graph topology or coordinates.
  const palette = findBotanicalPalette('golden-autumn')!;
  const recoloredOak: TreeRecipe = applyPaletteToTreeRecipe(oakBase, palette);
  assert.equal(isAppearanceOnlyTreeChange(oakBase, recoloredOak), true);
  const recoloredGraph = adaptTreeRecipeToPlantGraph(recoloredOak);
  assert.deepEqual(recoloredGraph, oakGraph);

  // Conifer -> needles, palm -> fronds, orchard -> fruits, ornamental -> flowers
  assert.ok(summarizePlantGraph(adaptTreeRecipeToPlantGraph(createTreeRecipe('pine', 'FG-PINE'))).organCountsByKind.needle > 0);
  assert.ok(summarizePlantGraph(adaptTreeRecipeToPlantGraph(createTreeRecipe('palm', 'FG-PALM'))).organCountsByKind.frond > 0);
  assert.ok(summarizePlantGraph(adaptTreeRecipeToPlantGraph(createTreeRecipe('apple', 'FG-APPLE'))).organCountsByKind.fruit > 0);

  // Shrubs V1, V2, V3
  const shrubRecipes = [
    createShrubRecipe('round', 'FG-SHRUB-V1', 'cartoon'),
    createBoxwoodRecipe('FG-SHRUB-V2'),
    createBotanicalShrubRecipe('azalea', 'FG-SHRUB-V3', 'stylized'),
    createBotanicalShrubRecipe('hydrangea', 'FG-SHRUB-HYD', 'stylized'),
  ];
  for (const shrubRecipe of shrubRecipes) {
    const graph = adaptShrubRecipeToPlantGraph(shrubRecipe);
    const check = validatePlantGraph(graph);
    assert.equal(check.valid, true, check.errors.join('; '));
    const recolored = applyPaletteToShrubRecipe(shrubRecipe, palette);
    assert.equal(isAppearanceOnlyShrubChange(shrubRecipe, recolored), true);
    assert.deepEqual(adaptShrubRecipeToPlantGraph(recolored), graph);
  }
});

test('FG-016: validatePlantGraph catches invalid topology, cycles, and non-unit quaternions', () => {
  const broken: PlantGraph = {
    speciesId: 'test',
    seed: 'BAD-GRAPH',
    rootIds: ['axis:a'],
    axes: [
      {
        id: 'axis:a',
        parentId: 'axis:b',
        order: 0,
        points: new Float32Array([0, 0, 0, 0, 1, 0]),
        radii: new Float32Array([0.1, -0.02]),
        age: 0.5,
        stiffness: 0.8,
      },
      {
        id: 'axis:b',
        parentId: 'axis:a',
        order: 1,
        points: new Float32Array([0, 1, 0, 1, 2, 0]),
        radii: new Float32Array([0.05, 0.02]),
        age: 0.5,
        stiffness: 0.5,
      },
    ],
    organs: [
      {
        id: 'organ:0',
        axisId: 'missing-axis',
        kind: 'leaf',
        t: 1.4,
        orientation: [2, 0, 0, 0],
        scale: 0.2,
      },
    ],
  };

  const result = validatePlantGraph(broken);
  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 4);
  const bounds = computePlantGraphBounds(broken);
  assert.ok(bounds.dimensions[1] >= 2);
});

test('FG-039: botanical palette library and appearance-only diffing distinguish structural edits', () => {
  assert.ok(BOTANICAL_PALETTES.length >= 6);
  const palette = BOTANICAL_PALETTES[0]!;

  const baseTree = createTreeRecipe('oak', 'FG-PAL-1');
  const tallerTree: TreeRecipe = {
    ...baseTree,
    parameters: { ...baseTree.parameters, height: baseTree.parameters.height + 1.2 },
  };
  assert.equal(isAppearanceOnlyTreeChange(baseTree, tallerTree), false);
  assert.equal(isAppearanceOnlyTreeChange(baseTree, applyPaletteToTreeRecipe(baseTree, palette)), true);

  const baseProp = createNaturePropRecipe('sunflower', 'FG-PROP-1');
  const recoloredProp = applyPaletteToPropRecipe(baseProp, palette);
  assert.equal(isAppearanceOnlyPropChange(baseProp, recoloredProp), true);
  assert.equal(
    isAppearanceOnlyPropChange(baseProp, { ...baseProp, lod: 2 }),
    false,
  );
});

test('FG-056: StageProfiler computes deterministic p50/p95 metrics and valid CSV output', () => {
  assert.equal(computePercentile([10, 20, 30, 40, 50], 50), 30);
  assert.equal(computePercentile([10, 20, 30, 40, 50], 95), 48);

  const profiler = new StageProfiler();
  for (let sample = 1; sample <= 5; sample++) {
    profiler.record('B01:oak:lod0', 'graph', sample * 2);
    profiler.record('B01:oak:lod0', 'geometry', sample * 10);
  }
  profiler.measure('B01:azalea:lod1', 'graph', () =>
    adaptShrubRecipeToPlantGraph(createBotanicalShrubRecipe('azalea', 'B01-AZ', 'stylized')),
  );

  const summary = profiler.summarize();
  assert.equal(summary.length, 3);

  const oakGeometry = summary.find(row => row.scenario === 'B01:oak:lod0' && row.stage === 'geometry');
  assert.ok(oakGeometry);
  assert.equal(oakGeometry.samples, 5);
  assert.equal(oakGeometry.p50Ms, 30);
  assert.equal(oakGeometry.p95Ms, 48);

  const csv = profiler.exportCsv();
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'scenario,stage,samples,min_ms,mean_ms,p50_ms,p95_ms,max_ms');
  assert.equal(lines.length, 4);
  assert.ok(lines.some(line => line.startsWith('B01:oak:lod0,geometry,5,')));
});
