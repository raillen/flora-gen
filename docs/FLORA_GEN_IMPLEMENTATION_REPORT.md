# Flora Gen — Relatório de Implementação (Evolução v2.0 Browser-Native)

Data: 2026-12-18  
Escopo: Modernização da fundação gráfica, núcleo morfológico botânico, perfis PBR, aceleração BVH, Web Worker pool, pipeline `glTF-Transform` + Meshopt, laboratório interativo e validação automatizada e visual.

---

## 1. Resumo Executivo

A evolução arquitetural do Flora Gen foi entregue mantendo o núcleo **100% browser-native** (Vanilla TypeScript estrito, DOM API, Vite, Three.js e Web Workers) e preservando integralmente as fronteiras de camadas (`tests/core-architecture.test.ts`), as receitas legadas, os 8 cenários clássicos de benchmark e os contratos da API REST v1.8.0 / MCP.

Principais entregas concluídas e verificadas:

- **Fundação gráfica modernizada**: migração de `three@0.128.0` para `three@0.187.0` com pipeline de espaço de cor atualizado (`SRGBColorSpace`, `NoColorSpace`, `LinearSRGBColorSpace`), `PCFShadowMap` sem avisos de depreciação e suporte headless Node.js no exportador GLB.
- **Núcleo morfológico puro (`src/core/` e `src/model/`)**: zero importações de Three.js ou DOM. Implementados ruído Simplex determinístico (`simplex-noise`), esquema declarativo `SpeciesDefinition` (12 espécies de referência), filotaxia (8 padrões), Space Colonization 3D com hash espacial e pipe model de Da Vinci, L-Systems paramétricos/estocásticos, superfícies orgânicas com frame de Bishop e tangentes `VEC4` (Lengyel), geradores de folhas simples/compostas, pétalas, flores e inflorescências, e orquestrador puro `species-builder.ts`.
- **Materiais PBR especializados e BVH**: 5 famílias de materiais procedurais em `DataTexture` (`bark`, `leaf`, `petal`, `wood`, `organic`) × 4 níveis de qualidade (`low-cost` 128px a `archviz` 1024px) com `MeshPhysicalMaterial`, além de aceleração de raycast via `three-mesh-bvh@0.10.1`.
- **Perfis de produção e paralelismo**: perfis `game` (GPU instancing, LODs, baixo custo de draw calls) e `archviz` (órgãos individualizados, espessura extrudada, texturas 1024px) executados fora da main thread via Web Worker pool (`src/workers/`) com transferência zero-copy de `ArrayBuffer` e fallback síncrono/microtask em Node.js.
- **Pipeline de otimização GLB (`glTF-Transform` + Meshopt)**: integração de `@gltf-transform/core`, `@gltf-transform/functions`, `@gltf-transform/extensions` (`ALL_EXTENSIONS`, incluindo `EXT_mesh_gpu_instancing`) e `meshoptimizer@1.3.0`, atingindo reduções medidas de **42,3% a 86,1%** no tamanho dos arquivos GLB.
- **Studio, API e documentação**: novo laboratório interativo `/?props=morphology`, rotas REST `GET /api/v1/morphology/species` e `POST /api/v1/morphology/generate`, 13 novos testes automatizados (incluindo round-trip com `GLTFLoader` + `MeshoptDecoder`) e 6 documentos técnicos em `docs/`.

---

## 2. Dependências Atualizadas e Adicionadas

| Pacote | Antes | Depois | Papel |
| --- | --- | --- | --- |
| `three` | `0.128.0` | `0.187.0` | Motor 3D WebGL moderno (`ColorSpace`, `MeshPhysicalMaterial`, `GLTFExporter`) |
| `@types/three` | `0.128.0` | `0.187.0` | Tipagem estrita alinhada ao Three.js r187 |
| `@gltf-transform/core` | — | `4.5.1` | Leitura/escrita de documentos glTF/GLB no navegador e Node.js |
| `@gltf-transform/functions` | — | `4.5.1` | Transforms `dedup`, `prune`, `weld`, `quantize`, `meshopt` |
| `@gltf-transform/extensions` | — | `4.5.1` | Registro de `ALL_EXTENSIONS` (`KHR_mesh_quantization`, `EXT_meshopt_compression`, `EXT_mesh_gpu_instancing`) |
| `meshoptimizer` | — | `1.3.0` | Codificação e decodificação Meshopt em WASM |
| `three-mesh-bvh` | — | `0.10.1` | Aceleração BVH de raycasting em geometrias de cena e laboratório |
| `simplex-noise` | — | `4.0.3` | Ruído Simplex 2D/3D determinístico para casca, curvatura e relevo orgânico |

---

## 3. Inventário de Arquivos Criados e Alterados

### Documentação técnica (Fase 1 e Relatório)
- Criados:
  - `docs/FLORA_GEN_TECHNICAL_AUDIT.md`
  - `docs/FLORA_GEN_BASELINE.md`
  - `docs/FLORA_GEN_STACK_RECOMMENDATIONS.md`
  - `docs/FLORA_GEN_ARCHITECTURE.md`
  - `docs/FLORA_GEN_ROADMAP.md`
  - `docs/FLORA_GEN_IMPLEMENTATION_REPORT.md`
- Atualizados: `README.md`, `ROADMAP.md`, `CHANGELOG.md`.

### Núcleo morfológico puro (`src/model/` e `src/core/`)
- Criados:
  - `src/model/assets/species-definition.ts` — esquema declarativo versionado e 12 espécies de referência.
  - `src/core/botany/phyllotaxis.ts` — 8 padrões filotáticos, 3 layouts e quaternions unitários.
  - `src/core/botany/space-colonization.ts` — Space Colonization 3D (Runions et al., 2007), hash espacial, 9 envelopes e pipe model de Da Vinci.
  - `src/core/botany/lsystem.ts` — reescrita paramétrica/estocástica, tartaruga 3D e 5 presets botânicos.
  - `src/core/geometry/organic-surfaces.ts` — varredura tubular com frame de Bishop, caneluras radiais, normais suaves, tangentes `VEC4` e validação topológica.
  - `src/core/botany/organs/leaf-generator.ts` — folhas simples e 4 tipos compostos com venação e espessura Archviz.
  - `src/core/botany/organs/petal-generator.ts` — 8 perfis de pétala com curvatura e borda ondulada.
  - `src/core/botany/organs/flower-generator.ts` — 5 simetrias florais, cálice, estames, pistilo e disco em espiral de Fibonacci.
  - `src/core/botany/organs/inflorescence-generator.ts` — 7 arranjos de inflorescência.
  - `src/core/botany/species-builder.ts` — composição pura de esqueleto, sprays foliares e flores em buffers transferíveis (`SpeciesMorphologyBuffers`).
- Atualizados:
  - `src/core/random.ts` — alias `createSeededRandom`.
  - `src/core/noise.ts` — Simplex 2D/3D determinístico, FBM, ridged FBM e domain-warped FBM.

### Geradores, renderização PBR, BVH e Workers
- Criados:
  - `src/generators/vegetation/morphology-bridge.ts` — conversão de `SpeciesMorphologyBuffers` para `THREE.Group` / `THREE.InstancedMesh`.
  - `src/rendering/vegetation/material-profiles.ts` — 5 famílias PBR procedurais em `DataTexture` × 4 presets de qualidade.
  - `src/rendering/bvh-raycast.ts` — wrapper de aceleração BVH (`three-mesh-bvh`).
  - `src/workers/worker-protocol.ts`, `src/workers/flora-worker.ts`, `src/workers/worker-pool.ts` — pool de Web Workers com buffers transferíveis, progresso e cancelamento (`AbortSignal`).
- Atualizados (migração Three.js r187 e BVH):
  - `src/rendering/vegetation/tree-viewport.ts`, `src/rendering/vegetation/map-viewport.ts`, `src/rendering/viewport.ts`, `src/rendering/vegetation/impostor-material.ts`, `src/rendering/vegetation/impostor-lab.ts`, `src/rendering/preset-thumbnails.ts`, `src/export/presentation-viewer.ts`, e arquivos de texturas/materiais para `SRGBColorSpace`/`NoColorSpace` e `PCFShadowMap`.

### Exportação, Perfis, Studio UI, API REST e Testes
- Criados:
  - `src/export/production-profiles.ts` — especificação unificada dos perfis `game` e `archviz`.
  - `src/export/gltf-pipeline.ts` — otimização glTF-Transform (`dedup`, `prune`, `weld`, `quantize`, `meshopt`) e validação estrutural de GLB.
  - `src/ui/vegetation/morphology-lab.ts` — laboratório interativo (`?props=morphology`) com Web Worker ao vivo, perfis PBR, LOD e exportação otimizada.
  - `tests/botanical-morphology.test.ts` — 5 testes de núcleo puro (filotaxia, Space Colonization, L-Systems, `SpeciesDefinition`, ruído).
  - `tests/botanical-organs-and-pipeline.test.ts` — 8 testes de órgãos, materiais PBR, perfis, `glTF-Transform` + Meshopt round-trip (`GLTFLoader` + `MeshoptDecoder`), Worker pool e endpoints HTTP.
- Atualizados:
  - `src/export/asset-glb.ts` — `HeadlessFileReader` para Node.js, assinatura r187 de `GLTFExporter.parse` e suporte a `optimization?: GlbOptimizationOptions`.
  - `src/export/engine-presets.ts` — metadado opcional `productionProfile` em manifestos e READMEs de engines.
  - `src/main.ts`, `src/ui/vegetation/lab-shared.ts`, `src/ui/vegetation/nature-exports.ts` — roteamento de `?props=morphology` e otimização `dedup`+`prune` em exportações GLB.
  - `src/api/express-router.ts` — endpoints `GET /api/v1/morphology/species` e `POST /api/v1/morphology/generate`.
  - `tests/fixtures/original-presets.json` — atualização de 4 snapshots de edifícios legados pela remoção de 28 triângulos degenerados nos polos de `THREE.SphereGeometry` no r187 (estrutura `parts` e `recipe` inalteradas).

---

## 4. Resultados de Benchmarks (Dados Medidos)

### 4.1. Regressão dos 8 cenários clássicos (`npm run benchmark`)

Todos os **8/8 cenários** passaram dentro do orçamento de tempo e com contagem exata de triângulos preservada:

| Cenário clássico | Triângulos | p50 (ms) | p95 (ms) | Orçamento | Status |
| --- | ---: | ---: | ---: | ---: | --- |
| Carvalho V10 | 86.738 | 190,74 | 230,76 | OK | PASS |
| Ipê Florido V10 | 138.252 | 209,04 | 254,88 | OK | PASS |
| Azaleia V3 | 20.188 | 24,97 | — | OK | PASS |
| Romãzeira | 25.596 | 34,43 | — | OK | PASS |
| Brócolis | 17.592 | 22,40 | — | OK | PASS |
| Girassol | 7.054 | 16,68 | — | OK | PASS |
| Vitória-Régia | 11.016 | 11,37 | — | OK | PASS |
| PlantGraph Organ Instancing | 1.722 | 5,77 | — | OK | PASS |

### 4.2. Novos ativos morfológicos e compactação GLB (`glTF-Transform` + Meshopt, LOD 0)

| Espécie (Perfil) | Triângulos / Tempo | GLB Bruto | Standard (`weld+dedup+prune`) | Quantized | Meshopt | Redução Máx. |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `oak-colonized` (Game, 315 sprays instanciados em 3 draw calls no Worker) | 109.206 tris (browser: 48,4 ms) / 7.769 tris base | 108,9 KB | 56,7 KB (-47,9%) | 46,6 KB (-57,2%) | 34,6 KB | **-68,2%** |
| `oak-colonized` (Archviz) | 51.490 tris / 112,6 ms | 2.765,5 KB | 1.405,5 KB (-49,2%) | 965,8 KB (-65,1%) | 391,2 KB | **-85,9%** |
| `fern-sword` (Game L-System) | 8.004 tris / 6,4 ms | 82,2 KB | 41,7 KB (-49,3%) | 30,9 KB (-62,4%) | 24,7 KB | **-69,9%** |
| `rose-garden` (Archviz) | 254.202 tris / 293,6 ms | 14.066,6 KB | 8.111,4 KB (-42,3%) | 5.862,4 KB (-58,3%) | 1.954,7 KB | **-86,1%** |
| `sunflower-helianthus` (Game, 76 instâncias) | 36.262 tris / 60,1 ms | 1.911,1 KB | 980,6 KB (-48,7%) | 667,8 KB (-65,1%) | 305,4 KB | **-84,0%** |
| `cactus-saguaro` (Game L-System canelado) | 6.199 tris / 19,2 ms | 419,2 KB | 225,0 KB (-46,3%) | 152,3 KB (-63,7%) | 78,0 KB | **-81,4%** |

---

## 5. Verificação Automatizada e em Navegador WebGL

### 5.1. Suíte automatizada
- **Build e checagem de tipos**: `npm run typecheck` e `npm run build` (Vite produção) — **PASS** sem erros.
- **Testes unitários e de integração**: **296 / 296 PASS**, incluindo:
  - `tests/core-architecture.test.ts` (zero vazamento de `three` ou DOM em `src/core/` e `src/model/`).
  - `tests/botanical-morphology.test.ts` (5/5 PASS).
  - `tests/botanical-organs-and-pipeline.test.ts` (8/8 PASS, validando `GLTFLoader` + `MeshoptDecoder` em round-trip e endpoints REST `/api/v1/morphology/*`).
  - `tests/presets.test.ts` (5/5 PASS após atualização de snapshots r187 em `tests/fixtures/original-presets.json`).

### 5.2. Verificação visual em Playwright (Chromium com WebGL)
Testado no servidor local (`http://localhost:3000/`) em três viewports obrigatórios (`1440x900`, `768x1024`, `390x844`):

- **Studio clássico (`/`)**: renderização 3D íntegra, `overflowX: 0` nos 3 viewports, **0 erros de console**.
- **Laboratório Morfológico (`/?props=morphology`)**:
  - Execução confirmada em thread separada (`Engine: Web Worker`, `48.4 ms` para `oak-colonized` com 315 sprays GPU-instanciados em 3 draw calls).
  - Troca interativa entre espécies e perfis (`game` ↔ `archviz`, inclusive `rose-garden` com 237.782 triângulos em 238,6 ms).
  - `overflowX: 0` em `1440px`, `768px` e `390px`, gaveta responsiva `.tree-panel` fechada por padrão em mobile/tablet para preservar o viewport 3D em tela cheia, **0 erros e 0 avisos de console**.

---

## 6. Limitações Conhecidas e Próximos Passos

1. **Compressão de textura KTX2/Basis em runtime**: o pipeline atual otimiza geometria, dedup, quantização e Meshopt 100% no browser; codificação KTX2 client-side permanece opcional fora do bundle padrão pelo peso do encoder WASM.
2. **Catálogo de espécies unificado**: as 12 espécies declarativas do novo núcleo coexistem sem quebra com o catálogo clássico de 312+ itens; uma migração gradual de famílias legadas para `SpeciesDefinition` pode ser feita de forma incremental.
3. **Baking de mapas em WebGPU / Compute**: no futuro, mapas PBR de 1024px+ e impostores octaédricos podem migrar para geração acelerada por WebGPU mantendo fallback WebGL2.
