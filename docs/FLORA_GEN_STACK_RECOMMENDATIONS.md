# Flora Gen — Technical Stack & Library Recommendations

Date: 2026-12-18
Evaluation criterion: 100% browser-native execution, MIT/Apache-2.0 compatible licensing, strict TypeScript ergonomics, bundle size discipline, Vite 8 + Node.js (`tsx` test suite) compatibility, and zero architectural bloat.

---

## 1. Decision Summary Matrix

| Candidate | Evaluated Version | License | Unpacked Size | Decision | Rationale |
| --- | --- | --- | ---: | --- | --- |
| **`three` + `@types/three`** | `0.187.0` | MIT | ~21.0 MB (tree-shaken) | **Integrar integralmente** | Replaces 5-year-old `0.128.0`. Modern WebGL2, `SRGBColorSpace` color management, modern `GLTFExporter`/`GLTFLoader`, `MeshPhysicalMaterial` (sheen/clearcoat/transmission/specular), `RoomEnvironment`, `InstancedMesh` improvements, and full compatibility with `three-mesh-bvh`. |
| **`@gltf-transform/core`** | `4.5.1` | MIT | ~1.84 MB | **Integrar integralmente** | Industry-standard, 100% browser-native (`WebIO`) glTF 2.0/GLB inspection, transformation, and re-packing pipeline. |
| **`@gltf-transform/functions`** | `4.5.1` | MIT | ~1.98 MB | **Integrar integralmente** | Provides `dedup`, `prune`, `weld`, `quantize`, `meshopt`, `normals`, and `tangents` configurable per export profile (`Game Asset` vs `Archviz`). |
| **`@gltf-transform/extensions`** | `4.5.1` | MIT | ~2.06 MB | **Integrar parcialmente** | Used selectively for `KHRONOS_EXTENSIONS` (`KHR_mesh_quantization`, `EXT_meshopt_compression`, `KHR_materials_sheen`/`transmission` preservation) gated by export preset compatibility. |
| **`meshoptimizer`** | `1.3.0` | MIT | ~313 KB (WASM/JS) | **Integrar parcialmente** | Lightweight WASM/JS mesh optimization (`MeshoptSimplifier`, `MeshoptEncoder` for glTF-Transform `meshopt` and vertex-cache/overdraw optimization) with graceful fallback when uncompressed GLB is chosen. |
| **`three-mesh-bvh`** | `0.10.1` | MIT | ~2.65 MB | **Integrar parcialmente** | Accelerates raycasting and spatial queries on high-triangle foliage/wood meshes (`86k–138k` tris) in viewports without rewriting existing geometry pipelines. |
| **`simplex-noise`** | `4.0.3` | MIT | ~109 KB | **Integrar integralmente** | Tiny, zero-dependency, deterministic seeded 2D/3D/4D Simplex noise. Integrates cleanly into `src/core/noise.ts` (zero Three.js/DOM deps) alongside fBm, ridged multifractal, and domain warping for both geometry and PBR materials. |
| **`EZ-Tree` (`dgreenheck/ez-tree`)** | Reference repo | MIT | — | **Utilizar como referência** | Clean parameter structure for deciduous tree presets and bark/branching ergonomics, but Flora Gen already has richer multi-species wood/collar/canopy engines (V1–V10 + 324 species). Better used as ergonomic reference than replacing Flora Gen's generators. |
| **`yomotsu/vegetation`** | Reference repo | MIT | — | **Utilizar como referência** | Useful reference for wind/billboard foliage patterns, already surpassed by Flora Gen's RGBA8 GPU wind shader (`wind-shader.ts`) and octahedral impostor baker. |
| **`manifold-3d`** | `4.0.0` | Apache-2.0 | ~841 KB (WASM) | **Não utilizar (agora)** | Heavy CSG/manifold WASM solver oriented toward solid CAD booleans. Botanical meshes (open thin leaf blades, petals, alpha-cutout sprays, tubular bark collars) do not require CSG booleans; pure TS parallel-transport tubes + organic surface validation are faster, lighter, and deterministic without WASM init overhead. |
| **KTX2 / Basis Universal (`ktx2` encoder)** | WASM encoder | Apache-2.0 | >2–4 MB WASM | **Não utilizar encoder pesado no bundle base; manter suporte opcional/fallback** | Encoding KTX2/ETC1S/UASTC in-browser requires large WASM transcoders/encoders (2–4 MB+) and SharedArrayBuffer/worker constraints. Standard PNG/WebP embedded in GLB offers universal support across Godot 4, Unity, Unreal 5, and Blender. Flora Gen's `gltf-pipeline.ts` exposes a clean hook for future opt-in KTX2 encoding while guaranteeing zero-dependency PNG/WebP output. |
| **Space Colonization / L-Systems / Phyllotaxis / Organs** | Native | MIT (internal) | ~25 KB TS | **Implementar algoritmo próprio** | Implementing in pure TypeScript under `src/core/botany/` guarantees strict `PlantGraph` compatibility, deterministic PRNG seeding, zero Three.js/DOM coupling (`tests/core-architecture.test.ts`), Web Worker transferability, and unit testability. |

---

## 2. Detailed Compatibility & Migration Notes

### 2.1 `three@0.128.0` → `three@0.187.0`
- **Color Management**: `renderer.outputEncoding = THREE.sRGBEncoding` → `renderer.outputColorSpace = THREE.SRGBColorSpace`. Texture color maps use `texture.colorSpace = THREE.SRGBColorSpace`; data maps (normal, roughness, AO, height) use `THREE.NoColorSpace` (default). `WebGLRenderTarget` options use `colorSpace` instead of `encoding`.
- **GLTFExporter API**: Updated from 3-arg `parse(input, onDone, options)` to 4-arg `parse(input, onDone, onError, options)` (or `parseAsync`). In Node.js headless tests, `FileReader` + `Blob` compatibility is preserved via `runInNodeGlbEnvironment`.
- **RoomEnvironment**: Still imported from `three/examples/jsm/environments/RoomEnvironment.js` (or `three/addons/environments/RoomEnvironment.js`), now provides `.dispose()`.
- **Lighting calibration**: Three.js r155+ unified physical light units (`useLegacyLights` removed). Key directional/hemisphere intensities in studio viewports are calibrated visually during Playwright verification so exposure remains balanced.
- **Shader chunks (`onBeforeCompile`)**: Verified `#include <begin_vertex>`, `#include <lights_fragment_end>`, `#include <dithering_fragment>`, `#include <tonemapping_fragment>` remain valid in r187 `MeshStandardMaterial` / `MeshDepthMaterial` / `MeshDistanceMaterial`.

### 2.2 `@gltf-transform/*` + `meshoptimizer`
- Imported dynamically or inside `src/export/gltf-pipeline.ts` so the core generation path (`src/core/`, `src/generators/`) stays completely decoupled and lightweight.
- Runs in both browser (`WebIO`) and Node.js (`tests/`) using pure `Uint8Array` GLB buffers.
- Configurable profiles:
  - **Game Asset**: `dedup()` + `prune()` + `weld()` + optional `quantize()` / `meshopt` (`EXT_meshopt_compression` opt-in for compatible engines, off by default for maximum universal compatibility in `GLTFLoader` without external decoder unless explicitly enabled).
  - **Archviz**: `dedup()` + `prune()` + high-precision float32 positions/normals/UVs (no lossy quantization), preserving tangents and full PBR texture channels.

### 2.3 `simplex-noise@4.0.3`
- Pure ES module with zero browser or Node-only APIs; safe inside `src/core/noise.ts` (passes `tests/core-architecture.test.ts`).
- Accepts our deterministic seeded PRNG (`createSeededPrng`), preserving 100% seed reproducibility across platforms.
