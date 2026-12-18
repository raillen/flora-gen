# Flora Gen — Prioritized Technical Roadmap

Date: 2026-12-18

---

## Execution Phases

| Phase | Initiative | Priority | Dependencies | Complexity | Expected Impact |
| --- | --- | :---: | --- | :---: | --- |
| **Phase 1** | Deep Technical Audit, Baseline Benchmarks & Target Architecture Docs | P0 | None | Low | Grounded evidence-based baseline (`docs/FLORA_GEN_*.md`) |
| **Phase 2** | Graphics Foundation Upgrade (`three@0.187.0` + `@types/three@0.187.0` + ColorSpace/GLTFExporter/Shader migration) | P0 | Phase 1 | Medium | Eliminates 5-year tech debt; enables modern PBR, `three-mesh-bvh`, clean GLB export & WebGL2 accuracy |
| **Phase 3** | Botanical Morphology Core (Declarative `SpeciesDefinition`, `SpaceColonization`, `LSystem`, `Phyllotaxis`, `simplex-noise` in `src/core/noise.ts`) | P0 | Phase 2 | High | Unlocks genuine organic branching, light-seeking canopies, vines, ferns, cacti, and botanically accurate organ distributions |
| **Phase 4** | Parametric Botanical Organ Generators (`organic-surfaces.ts`, `leaf-generator.ts`, `petal-generator.ts`, `flower-generator.ts`, `inflorescence-generator.ts` + `morphology-bridge.ts`) | P0 | Phase 3 | High | Elevates silhouette, close-up realism, compound leaves, multi-organ flowers, and structured inflorescences across Game & Archviz tiers |
| **Phase 5** | PBR Material Evolution (5 specialized botanical material families + 4 quality presets: `Low Cost`, `Balanced`, `High Quality`, `Archviz` + `three-mesh-bvh` raycast acceleration) | P1 | Phase 2, 4 | Medium | Stronger surface richness (bark fissures/moss, leaf venation/SSS, petal sheen/translucency) with controllable memory & draw-call cost |
| **Phase 6** | Browser Web Worker Pool + Dual Production Profiles (`Game Asset` vs `Archviz`) | P1 | Phase 3, 4 | Medium | Eliminates main-thread UI stalls during heavy procedural generation using zero-copy Transferable `ArrayBuffer`s |
| **Phase 7** | glTF Transform Optimization Pipeline (`@gltf-transform/core`, `@gltf-transform/functions`, `@gltf-transform/extensions`, `meshoptimizer`) + Engine Adapter Verification (Godot 4, Unity, UE5) | P0 | Phase 2, 6 | Medium | Smaller, cleaner, deduplicated, structurally validated GLB 2.0 assets tuned for Game vs Archviz workflows |
| **Phase 8** | Integration into UI/API/Generators + Full Test Suite, Before/After Benchmarks & Visual Playwright WebGL Verification (390px, 768px, 1440px) | P0 | Phases 2–7 | Medium | Verified zero-regression release with complete implementation report and updated repo docs (`README.md`, `ROADMAP.md`, `CHANGELOG.md`) |

---

## Key Risk Mitigations

1. **Three.js r128 -> r187 regressions**: Mitigated by upgrading and verifying all 283 existing tests (`npm test` + `npm run build`) BEFORE introducing new generators.
2. **Layer boundary violations**: Mitigated by placing all pure math/morphology/organ algorithms inside `src/core/` with zero Three.js/DOM imports, continuously checked by `tests/core-architecture.test.ts`.
3. **Node.js headless test/API compatibility**: Mitigated by maintaining synchronous main-thread fallback in `worker-pool.ts`, `WebIO` Uint8Array I/O in `gltf-pipeline.ts`, and Node GLB shims in `flora-engine.ts`.
4. **Bundle bloat**: Mitigated by dynamic-importing `@gltf-transform/*` and `meshoptimizer` on export, skipping unnecessary WASM CSG (`manifold-3d`) and heavy KTX2 encoders in the default bundle.
