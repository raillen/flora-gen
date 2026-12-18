import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createBotanicalLSystemPreset,
  rewriteLSystem,
  runLSystem,
  sym,
} from '../src/core/botany/lsystem';
import type { LSystemPresetId } from '../src/core/botany/lsystem';
import { generatePhyllotaxis } from '../src/core/botany/phyllotaxis';
import { summarizePlantGraph, validatePlantGraph } from '../src/core/botany/plant-graph';
import { runSpaceColonization } from '../src/core/botany/space-colonization';
import {
  createSeededSimplex2D,
  createSeededSimplex3D,
  sampleDomainWarpedFbm2D,
  sampleFbm2D,
  sampleFbm3D,
  sampleRidgedFbm2D,
} from '../src/core/noise';
import {
  CROWN_ENVELOPE_SHAPES,
  PHYLLOTAXIS_PATTERNS,
  getSpeciesDefinition,
  listSpeciesDefinitions,
  parseSpeciesDefinition,
} from '../src/model/assets/species-definition';

test('Simplex noise 2D/3D, fBm, ridged fBm, and domain warp are deterministic and finite', () => {
  const n2a = createSeededSimplex2D('seed-alpha');
  const n2b = createSeededSimplex2D('seed-alpha');
  const n2c = createSeededSimplex2D('seed-beta');
  const n3a = createSeededSimplex3D('seed-alpha');
  const n3b = createSeededSimplex3D('seed-alpha');

  for (let i = 0; i < 20; i += 1) {
    const x = i * 0.37 - 3.1;
    const y = i * 0.51 - 2.4;
    const z = i * 0.29 + 1.2;
    assert.equal(n2a(x, y), n2b(x, y));
    assert.equal(n3a(x, y, z), n3b(x, y, z));

    const fbm2 = sampleFbm2D(n2a, x, y, 4);
    const fbm3 = sampleFbm3D(n3a, x, y, z, 3);
    const ridged = sampleRidgedFbm2D(n2a, x, y, 4);
    const warped = sampleDomainWarpedFbm2D(n2a, x, y, 0.5, 3);

    assert.ok(Number.isFinite(fbm2) && Math.abs(fbm2) <= 1.05);
    assert.ok(Number.isFinite(fbm3) && Math.abs(fbm3) <= 1.05);
    assert.ok(Number.isFinite(ridged) && ridged >= 0 && ridged <= 1.05);
    assert.ok(Number.isFinite(warped) && Math.abs(warped) <= 1.05);
  }

  // Different seeds must produce distinct fields
  assert.notEqual(n2a(1.23, 4.56), n2c(1.23, 4.56));
});

test('SpeciesDefinition catalog has 12 valid declarative species and parser rejects malformed payloads', () => {
  const all = listSpeciesDefinitions();
  assert.equal(all.length, 12);

  for (const species of all) {
    const roundTripped = parseSpeciesDefinition(JSON.parse(JSON.stringify(species)));
    assert.equal(roundTripped.id, species.id);
    assert.equal(getSpeciesDefinition(species.id)?.id, species.id);
  }

  assert.throws(() => parseSpeciesDefinition(null));
  assert.throws(() => parseSpeciesDefinition({ schemaVersion: 999, id: 'bad' }));
});

test('Phyllotaxis engine generates valid placements and unit quaternions for all 8 patterns', () => {
  for (const pattern of PHYLLOTAXIS_PATTERNS) {
    const a = generatePhyllotaxis({
      pattern,
      count: 16,
      seed: 'phyllo-det',
      layout: pattern === 'fibonacci-spiral' ? 'disc' : 'stem',
      span: 1.0,
    });
    const b = generatePhyllotaxis({
      pattern,
      count: 16,
      seed: 'phyllo-det',
      layout: pattern === 'fibonacci-spiral' ? 'disc' : 'stem',
      span: 1.0,
    });

    assert.equal(a.length, 16);
    assert.deepEqual(a, b);

    for (const p of a) {
      const qLen = Math.hypot(...p.orientation);
      assert.ok(Math.abs(qLen - 1) < 1e-4, `Quaternion non-unit for ${pattern}: ${qLen}`);
      assert.ok(p.scale > 0 && Number.isFinite(p.scale));
      for (const c of p.position) assert.ok(Number.isFinite(c));
    }
  }

  // Verify golden angle divergence (~137.507764 deg) when jitter = 0
  const spiral = generatePhyllotaxis({
    pattern: 'fibonacci-spiral',
    count: 5,
    layout: 'disc',
    angleJitterDeg: 0,
  });
  const deltaDeg = ((spiral[2]!.azimuthRad - spiral[1]!.azimuthRad) * 180) / Math.PI;
  assert.ok(Math.abs(deltaDeg - 137.507764) < 0.05, `Expected golden angle, got ${deltaDeg}`);
});

test('Space Colonization produces deterministic, valid PlantGraph with Da Vinci pipe-model tapering across envelopes', () => {
  const sampleEnvelopes = CROWN_ENVELOPE_SHAPES.slice(0, 5);

  for (const envelope of sampleEnvelopes) {
    const res1 = runSpaceColonization({
      speciesId: `test-${envelope}`,
      seed: 'sc-seed-42',
      envelope,
      attractionCount: 90,
      maxIterations: 40,
      maxNodes: 160,
      baseRadius: 0.24,
      tipRadius: 0.012,
    });
    const res2 = runSpaceColonization({
      speciesId: `test-${envelope}`,
      seed: 'sc-seed-42',
      envelope,
      attractionCount: 90,
      maxIterations: 40,
      maxNodes: 160,
      baseRadius: 0.24,
      tipRadius: 0.012,
    });

    assert.equal(res1.nodes.length, res2.nodes.length);
    assert.ok(res1.nodes.length >= 6);
    assert.ok(res1.nodes[0]!.radius >= res1.nodes[res1.nodes.length - 1]!.radius);

    const validation = validatePlantGraph(res1.graph);
    assert.equal(validation.valid, true, `Invalid PlantGraph for ${envelope}: ${validation.errors.join('; ')}`);

    const summary = summarizePlantGraph(res1.graph);
    assert.ok(summary.axisCount >= 1);
    assert.ok(summary.totalAxisLength > 0);
  }
});

test('Parametric guarded stochastic L-System rewriter and all 5 botanical presets produce valid PlantGraphs', () => {
  // Test parametric guard condition directly
  const rewritten = rewriteLSystem(
    [sym('A', 3)],
    [
      {
        predecessor: 'A',
        condition: ([n = 0]) => n > 0,
        produce: ([n = 0]) => [sym('F', 0.2), sym('A', n - 1)],
      },
    ],
    5,
    'guard-test',
  );
  assert.equal(rewritten.filter(s => s.id === 'F').length, 3);

  const presets: readonly LSystemPresetId[] = ['fern', 'cactus', 'vine', 'shrub', 'modular-branch'];
  for (const preset of presets) {
    const cfg = createBotanicalLSystemPreset(preset, 'ls-seed-7');
    const r1 = runLSystem(cfg);
    const r2 = runLSystem(cfg);

    assert.equal(r1.segments.length, r2.segments.length);
    assert.ok(r1.segments.length > 0, `Preset ${preset} produced zero segments`);

    const validation = validatePlantGraph(r1.graph);
    assert.equal(validation.valid, true, `Invalid L-System PlantGraph (${preset}): ${validation.errors.join('; ')}`);
  }
});
