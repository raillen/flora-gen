# Flora Gen — Baseline Measurements (Pre-Evolution v1.8.0)

Date: 2026-12-18
Stack at baseline: `three@0.128.0`, `@types/three@0.128.0`, `typescript@6.0.3`, `vite@8.4.0`, `tsx@4.23.15`.

---

## 1. Build & Typecheck Verification

| Check | Command | Result |
| --- | --- | --- |
| TypeScript strict check | `npm run typecheck` (`tsc --noEmit`) | **PASS** (0 errors) |
| Production bundle build | `npm run build` (`vite build`) | **PASS** |
| Health endpoint | `GET http://localhost:3000/api/v1/health` | **200 OK** (`v1.8.0`, `speciesCount: 324`, 11 categories) |

---

## 2. Automated Test Suite Baseline

- Command: `npm test` (`node --import tsx --test tests/*.test.ts`)
- Result: **283 / 283 PASS** (0 failed, 0 skipped)
- Total duration: `~128.05s`
- Layer boundary check (`tests/core-architecture.test.ts`): **PASS**
- GLB structural validation & `GLTFLoader` round-trip (`tests/asset-glb.test.ts`, `tests/procthreetree-enhancements.test.ts`): **PASS**

---

## 3. Multi-Scenario Generation Benchmark Baseline

Command: `npm run benchmark` (`tsx scripts/run-benchmark.ts`)
Result: **PASS (8/8 scenarios within budget)**

| Scenario | p50 (ms) | p95 (ms) | Budget p95 (ms) | Triangles | Max Tris | Draw Calls | Status |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Carvalho V10 (LOD 0) | 134.27 | 184.32 | 1200 | 86,738 | 90,000 | 2 | PASS |
| Ipê Florido V10 (LOD 0) | 189.18 | 242.12 | 1500 | 138,252 | 180,000 | 4 | PASS |
| Azaleia V3 (LOD 0) | 22.78 | 30.19 | 800 | 20,188 | 75,000 | 3 | PASS |
| Romãzeira (Fruta Única) | 29.00 | 33.01 | 400 | 25,596 | 75,000 | 4 | PASS |
| Brócolis (Hortaliça Única) | 22.41 | 24.23 | 400 | 17,592 | 75,000 | 3 | PASS |
| Girassol (Flor Clássica) | 16.69 | 30.17 | 400 | 7,054 | 75,000 | 4 | PASS |
| Vitória-Régia (Flora Silvestre) | 13.15 | 14.47 | 400 | 11,016 | 75,000 | 2 | PASS |
| PlantGraph Organ Instancing (Tree+Shrub+Prop) | 6.40 | 7.68 | 250 | 1,722 | 25,000 | 6 | PASS |

---

## 4. Baseline Observations for Before/After Comparison

1. **Main-thread generation cost**: Heavy trees (`Carvalho V10` 184ms p95, `Ipê Florido V10` 242ms p95) run synchronously on the main thread; offloading geometry generation & post-processing to Web Workers will eliminate frame stalls in the browser UI.
2. **GLB export size & cleanliness**: Raw `GLTFExporter` r128 output does not deduplicate shared accessors/materials or apply mesh optimization/quantization. Post-evolution benchmarks will track byte-size reduction and `GLTFLoader` round-trip fidelity with `@gltf-transform/*`.
3. **New algorithm targets**: Space Colonization, L-System, Phyllotaxis, and Parametric Organ Generators (Leaf, Petal, Flower, Inflorescence) will be benchmarked alongside these 8 scenarios to guarantee deterministic sub-budget execution.
