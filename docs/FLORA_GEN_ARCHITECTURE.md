# Flora Gen — Target Modular Architecture

Date: 2026-12-18
Principle: **Evolve, do not rewrite.** Every new subsystem slots cleanly into Flora Gen's existing 5-layer architecture validated by `tests/core-architecture.test.ts`, preserving all 324 existing species, legacy recipes (`schemaVersion: 1 & 2`), REST API v1.8.0, MCP server, and 283 existing tests.

---

## 1. Layered Dependency Direction (Strict)

```
src/model/          (Pure data contracts, versioned recipes, SpeciesDefinition, ProductionProfile)
    ↓
src/core/           (Pure TS algorithms: zero DOM, zero Three.js — Web Worker & Node safe)
    ├── noise.ts                  (Periodic noise + seeded Simplex 2D/3D + fBm + ridged + domain warp)
    ├── geometry/
    │   ├── vector.ts, curve.ts, mesh.ts, botanical-primitives.ts
    │   └── organic-surfaces.ts   (Parallel-Transport tubes, Bézier patches, tangents, topology validation)
    └── botany/
        ├── plant-graph.ts        (Existing canonical skeleton + organ anchor graph)
        ├── colliders.ts, growth-simulation.ts, leaf-outline.ts, organ-instancing.ts
        ├── space-colonization.ts (NEW: Runions et al. 2007 3D spatial-hashed attraction solver)
        ├── lsystem.ts            (NEW: Parametric, guarded, stochastic seeded L-System + 3D turtle)
        ├── phyllotaxis.ts        (NEW: Golden-angle, helical, radial, whorled, decussate, distichous)
        └── organs/               (NEW: Pure geometry generators returning PlantMeshBuffers)
            ├── leaf-generator.ts         (Simple & compound leaves, venation relief, curvature, thickness)
            ├── petal-generator.ts        (Parametric organic Bézier petals, curl, ruffle, twist)
            ├── flower-generator.ts       (Petals, sepals, stamens, anthers, pistil, receptacle, peduncle)
            └── inflorescence-generator.ts(Raceme, panicle, umbel, spike, capitulum, cluster)
    ↓
src/generators/     (Three.js BufferGeometry/Group/InstancedMesh adapters; zero rendering/ui/export)
    ├── vegetation/               (Existing V1–V10 trees, shrubs, aquatic + morphology bridge)
    │   └── morphology-bridge.ts  (NEW: Converts SpaceColonization/LSystem/Organs -> Three.js + PlantGraph)
    └── props/                    (Existing 231 props + enhanced organ integration)
    ↓
src/workers/        (NEW: 100% browser-native Web Worker pool with Transferable ArrayBuffers + Node fallback)
    ├── worker-protocol.ts        (Typed request/progress/cancel/transferable payload contracts)
    ├── flora-worker.ts           (Dedicated module Worker running pure core morphology & organ meshing)
    └── worker-pool.ts            (Pool manager with cancellation, progress callbacks & graceful fallback)
    ↓
src/rendering/      (Three.js r187 WebGL2 rendering, PBR materials, BVH raycasting, GPU wind, shaders)
    ├── environment.ts            (Modern PMREM RoomEnvironment + SRGBColorSpace)
    ├── bvh-raycast.ts            (NEW: three-mesh-bvh acceleration helper for high-poly meshes)
    └── vegetation/
        ├── pbr-engine.ts         (Existing PBR synthesizer + unified quality presets)
        ├── material-profiles.ts  (NEW: Bark/Leaf/Petal/Wood/Organic PBR factories + 4 quality presets)
        └── wind-shader.ts        (r187-verified RGBA8 GPU wind + synchronized shadow shaders)
    ↓
src/export/         (GLB/OBJ/Multi-LOD/Engine packs + glTF Transform post-processing)
    ├── asset-glb.ts              (r187 GLTFExporter + optional glTF Transform pipeline integration)
    ├── gltf-pipeline.ts          (NEW: @gltf-transform/core+functions + meshoptimizer Game vs Archviz pipeline)
    ├── production-profiles.ts    (NEW: Unified Game Asset vs Archviz profile definitions)
    ├── glb-validator.ts          (Existing strict binary GLB 2.0 validator)
    └── engine-presets.ts         (Godot 4, Unity, Unreal Engine 5 sidecars + profile metadata)
    ↓
src/ui/ & src/api/  (Studio UI controls for Production Profiles, Morphology/Quality & REST/MCP/CLI exposure)
```

---

## 2. Key Architectural Contracts

### 2.1 Declarative Species Definition (`src/model/assets/species-definition.ts`)
- Versioned (`schemaVersion: 1`), JSON-serializable, validated at boundaries with strict type narrowing.
- Declares:
  - **Growth architecture**: `space-colonization` | `lsystem` | `hierarchical-tiers` | `rosette` | `climbing-vine`
  - **Branching & tropism**: apical dominance, max order, branching angles, pipe-model exponent, gravitropism, phototropism, crown envelope shape
  - **Phyllotaxis**: pattern (`fibonacci-spiral`, `helical`, `whorled`, `decussate`, `opposite`, `alternate`, `distichous`, `radial`), divergence angle, pitch/roll curves
  - **Organs**: leaf descriptor (simple/compound, shape, margin, venation, curvature), petal/flower/inflorescence descriptors, fruit/root traits
  - **Materials & Maturity**: material family presets (`bark`, `leaf`, `petal`, `wood`, `organic`), age/maturity scale curves, randomization bounds
- Ships with curated presets covering key botanical archetypes (Oak, Pine, Willow, Birch, Shrub, Fern, Rose, Orchid, Sunflower, Daisy, Cactus, Vine) plus lossless adapter helpers to/from Flora Gen recipes.

### 2.2 Dual Production Profiles (`Game Asset` vs `Archviz`)
Unified across geometry, PBR materials, and glTF export:
- **Game Asset (`game`)**:
  - Multi-LOD budgets (LOD 0–3 + Billboard/Impostor support)
  - Alpha-tested foliage cards/clusters, low draw calls, instancing-ready
  - PBR texture presets: `low-cost` (256–512px) or `balanced` (512–1024px)
  - glTF Transform pipeline: `dedup`, `prune`, `weld`, vertex-cache optimization, optional quantization (`KHR_mesh_quantization`) / `meshopt`
- **Archviz (`archviz`)**:
  - High silhouette fidelity, individualized 3D leaves/petals/stamens, fine curvature & venation relief
  - PBR texture presets: `high-quality` (1024px) or `archviz` (2048px) with full channel set (albedo, normal, roughness, AO, optional sheen/translucency)
  - glTF Transform pipeline: lossless `dedup` + `prune` + smooth normals/tangents, preserving float32 geometric precision

### 2.3 Web Worker Offloading (`src/workers/`)
- Pure `src/core/` builders return flat typed arrays (`Float32Array` positions/normals/uvs/colors/weights, `Uint32Array` indices) transferred with **zero-copy Transferables** across Worker boundaries.
- Supports job IDs, incremental progress events, cooperative cancellation, and automatic synchronous fallback in headless Node.js environments (REST API, CLI, `node:test`).
