import {
  formatBenchmarkMarkdown,
  runMultiScenarioBenchmark,
  type BenchmarkScenarioSpec,
} from '../src/core/telemetry/benchmark-runner';
import { createNaturePropAsset } from '../src/generators/props/nature-prop-mesh';
import { generateDeciduousTree } from '../src/generators/vegetation/deciduous-tree';
import { buildInstancedOrgansFromGraph } from '../src/generators/vegetation/organ-instancer';
import {
  adaptNaturePropToPlantGraph,
  adaptShrubRecipeToPlantGraph,
  adaptTreeRecipeToPlantGraph,
} from '../src/generators/vegetation/plant-graph-adapters';
import { generateShrubAsset } from '../src/generators/vegetation/shrub-asset';
import { createNaturePropRecipe } from '../src/model/assets/nature-prop';
import { createShrubRecipe } from '../src/model/assets/shrub';
import { createTreeRecipe, type TreeRecipe } from '../src/model/assets/tree';

const oakRecipe = createTreeRecipe('oak', 'BENCH-OAK-01');
const baseIpeRecipe = createTreeRecipe('oak', 'BENCH-IPE-01');
const ipeRecipe: TreeRecipe = {
  ...baseIpeRecipe,
  parameters: {
    ...baseIpeRecipe.parameters,
    ornamental: 'ipe-yellow',
    bloomStage: 'bloom',
  },
};
const azaleaRecipe = createShrubRecipe('azalea', 'BENCH-AZALEA-01');
const pomegranateRecipe = createNaturePropRecipe('pomegranate', 'BENCH-POM-01');
const broccoliRecipe = createNaturePropRecipe('broccoli', 'BENCH-BROC-01');
const sunflowerRecipe = createNaturePropRecipe('sunflower', 'BENCH-SUN-01');
const victoriaRecipe = createNaturePropRecipe('victoria-regia', 'BENCH-VIC-01');

const scenarios: readonly BenchmarkScenarioSpec[] = [
  {
    id: 'tree-oak-v10',
    label: 'Carvalho V10 (LOD 0)',
    iterations: 3,
    budgetP95Ms: 1200,
    maxTriangles: 90_000,
    run() {
      const asset = generateDeciduousTree(oakRecipe);
      const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
      asset.dispose();
      return metrics;
    },
  },
  {
    id: 'tree-ipe-v10',
    label: 'Ipê Florido V10 (LOD 0)',
    iterations: 3,
    budgetP95Ms: 1500,
    maxTriangles: 180_000,
    run() {
      const asset = generateDeciduousTree(ipeRecipe);
      const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
      asset.dispose();
      return metrics;
    },
  },
  {
    id: 'shrub-azalea-v3',
    label: 'Azaleia V3 (LOD 0)',
    iterations: 3,
    budgetP95Ms: 800,
    maxTriangles: 75_000,
    run() {
      const asset = generateShrubAsset(azaleaRecipe);
      const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
      asset.dispose();
      return metrics;
    },
  },
  {
    id: 'prop-pomegranate',
    label: 'Romãzeira (Fruta Única)',
    iterations: 3,
    budgetP95Ms: 400,
    maxTriangles: 75_000,
    run() {
      const asset = createNaturePropAsset(pomegranateRecipe);
      const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
      asset.dispose();
      return metrics;
    },
  },
  {
    id: 'prop-broccoli',
    label: 'Brócolis (Hortaliça Única)',
    iterations: 3,
    budgetP95Ms: 400,
    maxTriangles: 75_000,
    run() {
      const asset = createNaturePropAsset(broccoliRecipe);
      const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
      asset.dispose();
      return metrics;
    },
  },
  {
    id: 'prop-sunflower',
    label: 'Girassol (Flor Clássica)',
    iterations: 3,
    budgetP95Ms: 400,
    maxTriangles: 75_000,
    run() {
      const asset = createNaturePropAsset(sunflowerRecipe);
      const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
      asset.dispose();
      return metrics;
    },
  },
  {
    id: 'prop-victoria-regia',
    label: 'Vitória-Régia (Flora Silvestre)',
    iterations: 3,
    budgetP95Ms: 400,
    maxTriangles: 75_000,
    run() {
      const asset = createNaturePropAsset(victoriaRecipe);
      const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
      asset.dispose();
      return metrics;
    },
  },
  {
    id: 'plant-graph-instancing-suite',
    label: 'PlantGraph Organ Instancing (Tree+Shrub+Prop)',
    iterations: 5,
    budgetP95Ms: 250,
    maxTriangles: 25_000,
    run() {
      const treeInst = buildInstancedOrgansFromGraph(adaptTreeRecipeToPlantGraph(ipeRecipe), 0);
      const shrubInst = buildInstancedOrgansFromGraph(adaptShrubRecipeToPlantGraph(azaleaRecipe), 0);
      const propInst = buildInstancedOrgansFromGraph(adaptNaturePropToPlantGraph(pomegranateRecipe), 0);
      const metrics = {
        triangles: treeInst.triangles + shrubInst.triangles + propInst.triangles,
        drawCalls: treeInst.drawCalls + shrubInst.drawCalls + propInst.drawCalls,
        organCount:
          treeInst.plan.totalKeptOrgans
          + shrubInst.plan.totalKeptOrgans
          + propInst.plan.totalKeptOrgans,
      };
      treeInst.dispose();
      shrubInst.dispose();
      propInst.dispose();
      return metrics;
    },
  },
];

const report = runMultiScenarioBenchmark(scenarios);
console.log(formatBenchmarkMarkdown(report));
if (!report.passed) {
  process.exitCode = 1;
}
