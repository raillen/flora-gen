# Flora Gen — Technical Audit (v1.8.0 Baseline)

Date: 2026-12-18
Scope: Complete codebase audit of Flora Gen (`raillen/flora-gen`) prior to architectural and graphics evolution.
Target constraint: **100% browser-native core** (no Python, Blender, Houdini, external executables, or cloud generation services required).

---

## 1. Executive Summary

Flora Gen v1.8.0 is already a rich, well-structured Vanilla TypeScript + Vite + Three.js procedural 3D flora engine with **324 species across 11 categories**, **283 passing automated tests**, strict architectural layer enforcement (`tests/core-architecture.test.ts`), PBR procedural texture synthesis, GPU wind shaders, octahedral impostors, sprite-stack/2.5D sprite baking, engine packs (Godot 4, Unity, Unreal Engine 5), REST API, CLI, and MCP server.

However, the audit identified clear structural and technological bottlenecks that constrain the next jump in botanical fidelity, performance, and export quality:

| Classification | Finding | Impact |
| --- | --- | --- |
| **Proven Limitation** | `three@0.128.0` / `@types/three@0.128.0` (2021) uses legacy `sRGBEncoding`/`outputEncoding`, older `GLTFExporter` (3-arg signature + Node `FileReader` shim + `DataTexture` `Uint8ClampedArray` workaround), and lacks modern WebGL2/color-management/material features. | High |
| **Proven Limitation** | Zero Web Worker offloading (`src/workers/` does not exist). Geometry generation, PBR pixel synthesis (`pbr-engine.ts`), LOD baking, and GLB export execute synchronously on the browser main thread. | High |
| **Proven Limitation** | No dedicated **Space Colonization** (Runions et al., 2007), **Parametric Stochastic L-System**, or unified **Phyllotaxis** engines in `src/core/botany/`. Branching logic is hardcoded inside species-specific generators (`procthreetree-wood.ts`, `wood-v7.ts`, `wood-v8.ts`). | High |
| **Proven Limitation** | Botanical organs (leaves, petals, flowers, inflorescences) are generated ad-hoc inside monolithic files (`flower-generator.ts` is 2,280 lines; `procthreetree-wood.ts` is 1,398 lines; `pbr-engine.ts` is 3,730 lines) without a reusable parametric organ geometry API. | High |
| **Proven Limitation** | Export pipeline emits raw Three.js `GLTFExporter` GLBs with no glTF-Transform post-processing (`dedup`, `prune`, `weld`, vertex cache/quantize/meshopt) and no explicit **Game Asset** vs **Archviz** production profile across materials, geometry, and export. | High |
| **Proven Limitation** | Noise core (`src/core/noise.ts`, 28 lines) only provides basic periodic 2D value noise; `pbr-engine.ts` re-implements its own `hash2i`/`tileNoise`/`tileFbm`/`tileRidged` locally instead of sharing a rich 2D/3D simplex/fBm/domain-warp noise library. | Medium |
| **Proven Strength** | Strict layered architecture (`src/model/` -> `src/core/` -> `src/generators/` -> `src/rendering/` & `src/export/` -> `src/ui/`), validated by `tests/core-architecture.test.ts`. | Preserve |
| **Proven Strength** | Deterministic seed model (`src/model/assets/seed.ts`, `src/core/random.ts`), versioned canonical recipe schema (`schemaVersion: 1 & 2`), and 283 passing tests. | Preserve |
| **Proven Strength** | Structural GLB validator (`src/export/glb-validator.ts`), Multi-LOD ZIP bundler (`src/export/multi-lod-bundle.ts`), and Godot 4 / Unity / UE5 sidecar generators (`src/export/engine-presets.ts`). | Preserve & Enhance |
| **Proven Strength** | `PlantGraph` abstraction (`src/core/botany/plant-graph.ts`), capsule collider generation (`colliders.ts`), `growth-simulation.ts`, and `leaf-outline.ts`. | Preserve & Extend |

---

## 2. Current Architecture & Module Inventory

### 2.1 Enforced Layer Boundaries (`tests/core-architecture.test.ts`)
1. **`src/model/`**: Pure domain contracts, versioned recipes (`tree.ts`, `shrub.ts`, `aquatic.ts`, `nature-prop.ts`, `recipe-schema.ts`), deterministic PRNG seed derivation. Zero Three.js or DOM imports.
2. **`src/core/`**: Pure botanical/mathematical algorithms (`geometry/`, `botany/`, `impostor/`, `photo3d/`, `sprites/`, `spritestack/`, `telemetry/`, `textures/`, `noise.ts`, `random.ts`). Zero Three.js or DOM imports.
3. **`src/generators/`**: Builds Three.js `BufferGeometry` / `Group` / `InstancedMesh` from `model` + `core`. Prohibited from importing `rendering/`, `ui/`, or `export/`.
4. **`src/rendering/`**: WebGL viewports (`tree-viewport.ts`, `map-viewport.ts`, `viewport.ts`), PMREM `RoomEnvironment` (`environment.ts`), procedural PBR texture engines (`pbr-engine.ts`, `procthreetree-leaf-atlas.ts`, `prop-pbr.ts`), custom GLSL shaders (`wind-shader.ts`, `vegetation-style-material.ts`, `aquatic-water.ts`, `impostor-material.ts`).
5. **`src/export/`**: `asset-glb.ts`, `glb-validator.ts`, `asset-obj.ts`, `asset-manifest.ts`, `multi-lod-bundle.ts`, `engine-presets.ts`, `presentation-viewer.ts` (bundled as IIFE via `vite.config.ts`), `zip.ts`.
6. **`src/ui/`**: Vanilla TypeScript DOM labs (`tree-lab.ts`, `shrub-lab.ts`, `aquatic-lab.ts`, `map-lab.ts`, `impostor-lab.ts`, `prop-lab.ts`), material studio, inspector, archive modal.
7. **`src/api/`**: Express REST API v1.8.0, OpenAPI 3.1, MCP 2025-03-26 handler, job queue, headless software rasterizer, CLI, SDK generators.

---

## 3. Proven Technical Limitations (Evidence-Backed)

### 3.1 Graphics Foundation (`three@0.128.0`)
- **Deprecated color management**: 25+ call sites across `src/rendering/`, `src/export/`, `src/ui/`, and `src/generators/photo3d/` rely on `renderer.outputEncoding = Three.sRGBEncoding`, `texture.encoding = Three.sRGBEncoding / LinearEncoding`, and `WebGLRenderTarget({ encoding })`. These were replaced in Three.js r152+ by `outputColorSpace = THREE.SRGBColorSpace` and `texture.colorSpace = THREE.SRGBColorSpace / THREE.NoColorSpace`.
- **Legacy `GLTFExporter` limitations**: `src/export/asset-glb.ts` uses the legacy 3-argument `parse(group, onDone, options)` signature and includes a manual `prepareGlbTextures()` workaround converting `Uint8Array` `DataTexture` buffers to `Uint8ClampedArray`. `src/api/flora-engine.ts` injects a global `window.FileReader` shim specifically for r128 Node.js export.
- **UV channel for AO**: `ensureUv2Attributes` in `src/export/asset-glb.ts` and `deciduous-tree.ts` duplicates `uv` to `uv2`; in modern Three.js (r151+), `aoMap` uses `uv1` (or `channel = 0` on `uv`), requiring clean compatibility handling.
- **Shader injection points**: `wind-shader.ts`, `vegetation-style-material.ts`, `deciduous-tree.ts`, and `aquatic-composition.ts` patch `MeshStandardMaterial` via `onBeforeCompile` (`#include <begin_vertex>`, `#include <lights_fragment_end>`, `#include <dithering_fragment>`, `#include <tonemapping_fragment>`). These hooks must be audited and verified after upgrading Three.js.

### 3.2 Botanical Morphology & Procedural Geometry
- **No Space Colonization engine**: Existing trees (`procthreetree-wood.ts`, `wood-v7.ts`, `wood-v8.ts`) use fixed recursive tier branching. While visually capable for standard trees, there is no crown-volume attraction solver (Runions et al., 2007) capable of organic light-seeking canopies, wall-climbing vines, weeping/irregular crowns, or root networks.
- **No Parametric Stochastic L-System engine**: Ferns, cacti, vines, shrubs, and modular branching plants currently rely on imperative loops rather than a reusable grammar-driven rewriting + 3D turtle engine.
- **Scattered Phyllotaxis math**: `GOLDEN_ANGLE` is defined in `src/core/geometry/vector.ts`, but helical, radial, decussate, whorled, distichous, and alternate organ placement patterns are duplicated ad-hoc across generators.
- **Ad-hoc Organ Geometry**:
  - `src/core/botany/leaf-outline.ts` defines 2D silhouettes/margins, but there is no 3D parametric **Leaf Generator** (simple + compound pinnate/bipinnate/palmate/trifoliate, longitudinal/transverse curvature, midrib + venation relief, optional thickness, tangents, Game vs Archviz detail tiers).
  - `src/generators/props/flower-generator.ts` embeds `appendSculptedBlade` privately inside a 2,280-line file, preventing reuse by trees, shrubs, inflorescences, or a declarative species definition engine.
  - No standalone **Petal**, **Flower**, or **Inflorescence** (raceme, panicle, umbel, spike, capitulum, cluster) generators exist in `src/core/botany/`.

### 3.3 Materials & Noise
- **Duplicated noise implementations**: `src/core/noise.ts` has only 28 lines (`samplePeriodicNoise`), while `src/rendering/vegetation/pbr-engine.ts` re-implements periodic value noise locally. No 2D/3D Simplex noise or domain warping is available centrally for bark fissures, moss/lichen patches, petal venation, or organic surface variation.
- **Missing unified quality presets**: Material resolution and PBR channel complexity are not unified under selectable production profiles (`Low Cost`, `Balanced`, `High Quality`, `Archviz`).

### 3.4 Performance, Threading & Spatial Queries
- **Main-thread blocking**: Zero Web Workers exist (`src/workers/` absent). Heavy mesh generation (`Carvalho V10` ~184ms p95, `Ipê Florido V10` ~242ms p95), multi-LOD batch generation, and procedural PBR synthesis run synchronously on the UI thread.
- **No BVH acceleration**: Viewport raycasting (`map-viewport.ts`, `tree-viewport.ts`) and spatial picking over high-poly meshes (`86k–138k` triangles) use Three.js default brute-force triangle intersection without `three-mesh-bvh`.

### 3.5 Export Pipeline & Production Profiles
- **Unoptimized GLB output**: `src/export/asset-glb.ts` outputs raw `GLTFExporter` buffers without accessor deduplication, unused node/material pruning, vertex welding, vertex-cache optimization, or optional quantization/meshopt compression.
- **Single-track export profile**: While `TREE_BUDGET_PROFILE_SPECS` offers `studio`/`game`/`mobile` for tree recipes, there is no cohesive **Game Asset** vs **Archviz** profile spanning geometry detail, PBR texture channels/resolution, LOD budget, and GLB post-processing.

---

## 4. Redundant / Outdated Dependencies

| Package | Current | Status | Action |
| --- | --- | --- | --- |
| `three` | `0.128.0` | Severely outdated (5+ years old) | Upgrade to `0.187.0` |
| `@types/three` | `0.128.0` | Severely outdated | Upgrade to `0.187.0` |
| `express`, `vite`, `typescript`, `tsx`, `tailwindcss` | Current (`5.3`, `8.4`, `6.0`, `4.23`, `3.4`) | Healthy | Keep untouched |
| No redundant dependencies detected | — | Clean dependency graph | Keep minimal |

---

## 5. Already Solid Components (Do Not Break)

1. `src/core/botany/plant-graph.ts` — Clean renderer-agnostic `PlantGraph` data model and validator.
2. `src/core/botany/colliders.ts` — Deterministic trunk/limb capsule collider generation.
3. `src/core/botany/growth-simulation.ts` — Continuous annual growth curve + environmental conditions (`snow`, `moss`, `storm`, `lightning`, `charred`, `pruned`, `dead`).
4. `src/core/botany/leaf-outline.ts` — 9 botanical silhouettes × 6 margin styles, pure TS.
5. `src/export/glb-validator.ts` — Strict structural binary GLB 2.0 validator.
6. `src/export/engine-presets.ts` — Godot 4 (`.tscn`), Unity (`.meta` + C# Editor importer), Unreal Engine 5 (Python Interchange importer + cm Z-up manifest).
7. `src/api/*` — Complete REST v1.8.0, OpenAPI 3.1, MCP 2025-03-26, CLI, headless software rasterizer.
8. All 283 automated tests across `tests/*.test.ts`.
