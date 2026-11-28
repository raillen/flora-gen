# Flora Gen | Plano mestre de evolução procedural

**Pesquisa técnica e direção de produto · 28 de novembro de 2026 · Revisão 1**

**Escopo:** árvores, arbustos, personalização, modularização, design system, materiais, exportação e desempenho. Referência de código: [Flora Gen `2fcea7f`](https://github.com/raillen/flora-gen/tree/2fcea7f1cbf53293e6cfdb447b288a6c48014d84). Referência visual: [Polycraft `4462af6`](https://github.com/raillen/polycraft/tree/4462af6dd8833477a2666338237ef4fe9604308b). Documento de pesquisa e especificação, não uma declaração de funcionalidades implementadas.

## 1. Síntese executiva

O Flora Gen deve ser um editor procedural especializado, capaz de gerar plantas reconhecíveis, personalizáveis, reproduzíveis e econômicas para jogos. A prioridade não é criar V11, V12 e V13 sucessivamente; é consolidar os algoritmos existentes em um pipeline modular, permitindo combinar arquitetura botânica, órgãos vegetais, estilo e política de LOD independentemente.

- **P0 — Estabilizar:** CI verde, Pages publicado, regressões em WebGL, interface independente espelhando o Polycraft e validação das receitas legadas.
- **P1 — Consolidar:** grafo botânico, órgãos paramétricos, perfis de espécie, controle granular de edição, materiais, LOD, exportação GLB e benchmarks.
- **P2 — Expandir:** coníferas, árvores tropicais, arbustos especializados e topiaria; biblioteca de folhagens e flores. Só liberar novos perfis depois de aprovar a silhueta e os orçamentos.
- **P3 — Compor:** grupos, cercas vivas modulares, biomas, instancing em cenas densas e integração com o hub. Pomar permanece adiado conforme o roadmap histórico; fora da primeira entrega.

![Visão do pipeline modular](assets/pipeline.svg)

**Inventário desta proposta:** 92 melhorias acionáveis, 35 entradas de árvores e variantes, 30 entradas de arbustos e variantes, 32 referências externas técnicas e botânicas. O catálogo inclui os modelos existentes e candidatos futuros.

**Regra de produto:** a espécie define a identidade botânica; o estilo define a representação artística; o LOD define a representação econômica. Nenhum deles deve exigir a reescrita do gerador inteiro.

## 2. Auditoria do estado atual

| Área | Presente no snapshot | Lacuna a fechar |
|---|---|---|
| Árvores | V1–V10, quatro espécies base, quatro presets de ipês | Consolidar mecanismos e ampliar arquiteturas em vez de multiplicar versões |
| Arbustos | V1–V3, seis tipos, Buxinho V2, refinamento orgânico e sprays | Separar hábito, espécie e poda; garantir LOD e qualidade de perto |
| Estilos | Sete opções por categoria; faceted/stylized, cartoon, low-poly, hand-painted, toon, voxel, retro-ps1 | Contratos claros por estilo e paridade visual validada |
| Receitas | Seed, versão, LOD, parâmetros e validação | Migrações, sub-seeds estáveis, schemas, histórico, presets locais |
| Geometria | Sweeps, lote de malhas, copa, flores, fusão lenhosa | Grafo único, tesselação adaptativa, junções locais e qualidade da malha |
| Render | Three.js 0.128.0, OrbitControls, vento, luz, mapas botânicos | Política de material, sombras, shader de vento GPU, perfil de desempenho |
| Interface | Laboratórios separados; formulário com atualização automática e abas | Shell Polycraft, catálogo e componentes compartilhados |
| Exportação | OBJ, receita JSON, PNGs de mapas | GLB/glTF, MTL opcional, manifesto LOD e validação de reimportação |
| Pesquisa | Guias de vegetação, arbustos, flores, roadmap NAT-01–26 | Consolidar evidências sem apagar histórico e transformar lacunas em tarefas |

### 2.1 Bloqueio real de publicação

A execução [46170796525](https://github.com/raillen/flora-gen/actions/runs/46170796525) registrou **48 testes aprovados, 0 falhas**, após a correção da V2. Entretanto, `npm run build` parou no TypeScript. O deploy foi ignorado. A correção anterior resolveu a regressão dos testes, não toda a publicação.

| Arquivo | Diagnóstico de CI | Investigação/correção proposta |
|---|---|---|
| `src/generators/vegetation/shrub-v3.ts:148` | TS18048: `height` e `radius` possivelmente indefinidos | Tipar a tupla ou validar as entradas; não mascarar com `!` sem provar a invariável |
| `src/rendering/boxwood-material.ts:35` | TS2345: `Uint8Array<ArrayBufferLike>` não é `BufferSource` | Garantir buffer ArrayBuffer próprio e compatível no ponto de upload |
| `src/rendering/shrub-v3-material.ts:25` | TS2345, mesma incompatibilidade | Reutilizar solução tipada e testar textura |
| `tests/flower-bake.test.ts:15` | TS7022: `at` sem tipo inferível | Tipar explicitamente o valor conforme o contrato do teste |

P0: corrigir os quatro locais, executar `npm ci`, `npm test`, `npm run build` e confirmar implantação. Não desativar `strict`, testes ou validação de tipos. O erro não foi corrigido durante esta pesquisa. [Log do job](https://github.com/raillen/flora-gen/actions/runs/46170796525/job/141058553698).

### 2.2 O que não podemos afirmar ainda

Não há nesta pesquisa novos benchmarks executados em hardware nem capturas reais do build atual em WebGL. As medições a seguir são transcritas de registros históricos do projeto; algumas foram feitas no núcleo isolado, outras em prévias Canvas. Os gráficos são cálculos derivados, não medições novas de FPS. O catálogo proposto descreve alvos artísticos, não parâmetros científicos validados por espécie.

## 3. Evidência quantitativa do projeto

Fonte de árvores: [ENTREGA_ARVORES.md](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/docs/props/ENTREGA_ARVORES.md). Fonte de arbustos: [PESQUISA_ARBUSTOS.md](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/docs/props/PESQUISA_ARBUSTOS.md). Dados completos dos gráficos estão em `assets/metricas.csv`. As reduções foram calculadas como `100 × (1 − alternativa / referência)`.

### 3.1 Árvores V2 — referência legada

Seed `PC-OAK-001`, presets adultos saudáveis, verão exceto bordo no outono. Triângulos do núcleo V2.

| Espécie | LOD0 | LOD1 | LOD2 | Redução LOD0→2 |
| --- | --- | --- | --- | --- |
| Carvalho | 4.136 | 1.422 | 214 | 94,8% |
| Salgueiro | 4.136 | 1.422 | 214 | 94,8% |
| Bordo | 4.614 | 1.582 | 236 | 94,9% |
| Bétula | 4.136 | 1.422 | 214 | 94,8% |

![Triângulos por LOD na V2](assets/arvores-v2.svg)

Esses resultados mostram que a estrutura legada é útil como baseline de economia. Não significam que a V2 tenha a qualidade visual das versões recentes. Preservar seu contrato e as regressões é importante para receitas antigas e estilo econômico.

### 3.2 Ipê — bake de flores V6

Seed `PC-OAK-001`, altura nominal 6,2 m, 10 flores/cacho, diâmetro 0,17 m, raio do cacho 0,20 m, profundidade 0,85, fração de corolas 0,15. Comparação histórica dentro da mesma configuração, não comparação de imagens visualmente equivalentes.

| LOD | Flores lógicas | Cachos | Cards | Corolas | Híbrido | Baked | Red. vs corolas |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 1.280 | 128 | 53.384 | 309.108 | 88.440 | 14.576 | 95,3% |
| 1 | 480 | 48 | 9.944 | 41.396 | 3.634 | 3.634 | 91,2% |
| 2 | 370 | 37 | 5.668 | 30.578 | 1.376 | 1.376 | 95,5% |

![Custo de representação floral no LOD0](assets/flores.svg)

**Decisão:** preservar as corolas reais como opção hero/close-up. Usar atlas baked e representação híbrida para uso geral. Medir contorno, parallax, qualidade em vistas oblíquas, mapa normal, overdraw e sombra antes de recomendar um modo padrão. Um card barato pode aumentar o trabalho de pixels se houver grande área transparente.

### 3.3 Árvores V7–V10 — custo da madeira e da copa

Ipê-amarelo `PC-OAK-001`, florada cheia, altura nominal 6,2 m, raio 0,28 m, exposição 0,65, baked, 16 flores/cacho; comparação geométrica isolada.

| Versão | LOD0 | LOD1 | LOD2 | Flores lógicas LOD0 |
| --- | --- | --- | --- | --- |
| V7 | 23.244 | 4.446 | 1.916 | 2.144 |
| V8 | 29.108 | 9.850 | 1.916 | 2.144 |
| V9 | 29.578 | 10.354 | 1.916 | 2.384 |
| V10 | 29.578 | 10.354 | 1.916 | 2.384 |

![Evolução do custo geométrico V7–V10](assets/versoes.svg)

A fusão lenhosa e a arquitetura da copa têm um custo importante, especialmente no LOD1. Investigar junções locais, resolução por região, redução de ramos por relevância e reutilização do grafo. A meta não é voltar visualmente à V2, mas obter boa relação qualidade/custo.

### 3.4 Arbustos V3 — folhagem individual versus híbrida

Registro histórico: 126 combinações (6 tipos × 7 estilos × 3 LODs), 36 atlas híbridos e validação geométrica em V8 após adaptação manual dos módulos. Não equivale ao build oficial nem à validação de WebGL.

| Perfil | LOD | Individual | Híbrido | Cards | Atlas px | Redução |
| --- | --- | --- | --- | --- | --- | --- |
| Arredondado | 1 | 7.464 | 1.476 | 90 | 1.280 | 80,2% |
| Arredondado | 2 | 1.760 | 252 | 18 | 320 | 85,7% |
| Rasteiro | 1 | 4.088 | 1.312 | 80 | 1.152 | 67,9% |
| Rasteiro | 2 | 1.360 | 224 | 16 | 256 | 83,5% |
| Vertical | 1 | 3.912 | 1.312 | 80 | 1.152 | 66,5% |
| Vertical | 2 | 1.352 | 224 | 16 | 256 | 83,4% |
| Cerca viva | 1 | 9.312 | 1.968 | 120 | 1.408 | 78,9% |
| Cerca viva | 2 | 2.352 | 336 | 24 | 320 | 85,7% |
| Azaleia | 1 | 5.032 | 3.424 | 80 | 1.152 | 32,0% |
| Azaleia | 2 | 2.172 | 224 | 16 | 512 | 89,7% |
| Hortênsia | 1 | 4.632 | 3.732 | 54 | 1.024 | 19,4% |
| Hortênsia | 2 | 1.760 | 252 | 18 | 640 | 85,7% |

![Folhagem individual versus híbrida no LOD2](assets/hibridos.svg)

Investir em clusters com âncoras estáveis, máscaras recortadas, dilatação do atlas e mipmaps que preservem cobertura. Azaleia e hortênsia precisam de orçamento separado para flores e sépalas; a redução no LOD1 é menos expressiva nesses perfis.

### 3.5 Arbustos V3 — refinamento de perto

Seed `PC-CLOSEUP-TEST`, Stylized LOD0. Contagens de folhas inferiores consideram âncoras abaixo de 30% da altura nominal; não são área visível real.

| Perfil | Original | Adaptativo | Alto detalhe | Red. adaptativo | Folhas inf. antes | Depois | Brotos |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Arredondado | 35.592 | 21.260 | 36.080 | 40,3% | 218 | 364 | 5 |
| Rasteiro | 13.856 | 12.584 | 21.068 | 9,2% | 278 | 540 | 15 |
| Vertical | 12.488 | 11.076 | 16.560 | 11,3% | 110 | 186 | 19 |
| Cerca viva | 39.824 | 26.832 | 45.216 | 32,6% | 574 | 860 | 18 |
| Azaleia | 13.136 | 11.006 | 16.316 | 16,2% | 38 | 103 | 13 |
| Hortênsia | 20.520 | 12.300 | 20.128 | 40,1% | 8 | 54 | 7 |

![Refinamento adaptativo versus alto detalhe](assets/refinamento.svg)

O adaptativo é um candidato a padrão, mas exige aprovação visual. O perfil alto detalhe não é uma redução universal de custo. A prévia independente do Buxinho V2 registrou 29.888/12.448/9.784 triângulos nos LOD0/1/2, acima dos objetivos históricos de 2.000–8.000 / 500–2.000 / 100–500; era Canvas, não o aplicativo final.

## 4. Pesquisa externa: técnicas a adotar e a avaliar

Os identificadores R01–R32 apontam para as fontes no final. As decisões são propostas de engenharia específicas do Flora Gen, não afirmações de que as fontes tenham validado este código.

| Técnica | Onde aplicar | Trade-off e teste de aceitação | Fonte |
|---|---|---|---|
| Ramificação paramétrica hierárquica | Famílias de árvores e arbustos | Barata e controlável; testar diversidade sem padrões repetitivos | R01, R02 |
| Gramáticas L-system | Desenvolvimento, nós, entrenós, padrões foliares | Expressiva; limitar profundidade, expansão e custo | R01, R03 |
| Colonização espacial | Copa irregular, vazios, poda, competição | Atratores e raio de influência dão controle de ocupação; usar índice espacial | R04 |
| Crescimento auto-organizado | Evolução de ramos sob luz e competição | Maior plausibilidade; custo e ajuste; protótipo opcional após P1 | R05 |
| Arquitetura botânica multiescala | Grafo, órgãos e perfis de espécie | Separar módulo, eixo, unidade de crescimento e folha | R06, R07 |
| Sweep com frames estáveis | Troncos, ramos, raízes, pedicelos | Adaptar segmentos a curvatura; medir junções e UVs | R02, I01 |
| Fusão implícita local | Junções complexas e flare | Evitar amostrar toda a caixa da árvore em alta resolução; comparar erro e tempo | I01 |
| Edição de gerador e de nó | Personalização artística | Overrides vinculados a IDs determinísticos; invalidar quando o nó não existe | R08 |
| LOD por relevância | Ramos, folhas, frondes | Não só distância: tamanho, cobertura e importância estrutural; validar popping | R09 |
| Instancing/batching | Folhas, flores, grupos de plantas | Agrupar geometrias/materiais; comparar com merge de buffers e culling | R10, R11 |
| Vento GPU | Flexão geral e flutter foliar | Separar movimento global/local; garantir base imóvel e sombras coerentes | R10, R11 |
| Two-sided lighting | Folhas finas e pétalas | Luz transmitida aproximada; não tratar como SSS físico | R12 |
| Alpha mask / cobertura | Folhas e sprays | Evitar blending indiscriminado, avaliar MSAA alpha-to-coverage se suportado | R12, R13 |
| GLB e PBR | Exportação interoperável | Fallback de shaders customizados, validação e round-trip | R13, R14 |
| KTX2 e meshopt | Distribuição de assets | Reduzir download e/ou memória; avaliar decodificação e qualidade por mapa | R15, R16, R17 |
| Web Workers | Geração e bake fora da UI | Transferir ArrayBuffers; cancelar ou descartar resultados antigos | R18 |
| Medição CPU/GPU e WebGL | Viewport e cena densa | Evitar leituras GPU síncronas e medir gargalo real | R19 |

### 4.1 Referências de ferramentas e produto

| Referência | Princípio reaproveitável | Aplicação no Flora Gen |
|---|---|---|
| SpeedTree Modeler 10 (R08, R09) | Geradores e edição por nó; colisão; forças; estações e LOD | Inspetor simples + modo avançado de edição de partes |
| OpenAlea / PlantGL / MTG (R07) | Componentes independentes e representação multiescala | Grafo botânico desacoplado da renderização |
| Sapling Tree Gen (R20) | Parâmetros de forma, ramos, folhas e animação | Catálogo de presets configuráveis, composição modular |
| EZ-Tree (R21) | Editor e biblioteca Three.js | Comparar experiência e formatos, sem copiar código/assets sem revisão de licença |
| PlantGen (R22) | Catálogo por forma de crescimento e região | Biblioteca orientada a perfis de dados; ferramenta externa em desenvolvimento |

Não adotar outro motor apenas por popularidade. O foco é transformar boas referências em contratos pequenos, testáveis e compatíveis com os recursos existentes.

## 5. Arquitetura modular proposta

![Grafo botânico e representação dos órgãos](assets/grafo.svg)

### 5.1 Módulos e direção de dependências

| Módulo proposto | Contrato | Responsabilidade |
|---|---|---|
| `core/recipe` | `Recipe`, `schemaVersion`, `generatorVersion` | Validação, migração e serialização canônica |
| `core/random` | `random(seed, namespace, nodeId)` | Sub-seeds isoladas por ramo/órgão/material |
| `botany/catalog` | `SpeciesProfile`, `GrowthForm` | Taxonomia, hábitos, órgãos, sazonalidade, referências |
| `botany/graph` | `PlantGraph`, `Axis`, `OrganAnchor` | Eixos, hierarquia, nós, raios, ordem e idade |
| `botany/strategies` | `BranchingStrategy` | Hierárquica, verticilada, simpodial, colonização, palmeira |
| `geometry/wood` | `MeshBuffers` | Sweep, raiz, junção, UV e redução de malha |
| `geometry/organs` | `OrganMesh` | Folha, agulha, fronde, flor, sépala e botão |
| `geometry/foliage` | `FoliagePlan` | Distribuição, colisão, clusters e cobertura |
| `styles` | `StylePolicy` | Geometria, paleta, material e representação permitida |
| `lod` | `LodPolicy`, `Budget` | Seleção de eixos, substituição de órgãos e impostores |
| `materials` | `MaterialRecipe`, `TextureSet` | Atlas e PBR, transmissão, caches e ciclo de vida |
| `rendering` | `RenderAsset`, `ViewportAdapter` | Three.js, câmera, luz, vento, dispose |
| `workers` | `GenerationRequest`, `GenerationResult` | Fila, cancelamento, progresso, buffers transferíveis |
| `export` | `ExportProfile`, `AssetManifest` | OBJ, glTF, GLB, mapas, metadados e validação |
| `studio` | `StudioState`, `Command` | Estado, undo/redo, presets e ações de usuário |
| `ui` | Componentes do design system | Shell, HUD, catálogo, inspetor, feedback |
| `tests` | Fixtures + snapshots + benchmarks | Contratos, propriedades, visual, performance e integração |

O núcleo de dados não importa DOM, Canvas ou Three.js. Adaptadores fazem a conversão em buffers/meshes. Mantenha os módulos antigos por trás de adapters; não remova V1–V10 e V1–V3 enquanto receitas legadas dependem deles. Só extrair pacote compartilhado da suíte depois de haver pelo menos dois consumidores reais e um contrato estável.

### 5.2 Esboço de contratos TypeScript (proposta)

```ts
interface PlantGraph {
  rootIds: readonly string[];
  axes: readonly Axis[];
  organs: readonly OrganAnchor[];
}
interface Axis {
  id: string;
  parentId: string | null;
  order: number;
  points: Float32Array; // xyz em metros
  radii: Float32Array;  // um raio por ponto
  age: number;
  stiffness: number;
}
interface OrganAnchor {
  id: string;
  axisId: string;
  kind: 'leaf' | 'needle' | 'flower' | 'bud' | 'fruit' | 'frond';
  t: number; // posição normalizada no eixo
  orientation: readonly [number, number, number, number];
  scale: number;
}
interface SpeciesProfile {
  id: string;
  revision: number;
  growthForm: string;
  organProfiles: readonly string[];
  phenologyProfile: string;
  referenceIds: readonly string[];
}
```

`PlantGraph` representa a planta lógica; `StylePolicy` e `LodPolicy` não alteram sua identidade. Uma transformação de parâmetros muda apenas os estágios dependentes. Cada nó recebe ID estável derivado da hierarquia e de seed namespaced; adicionar um controle de cor não deve deslocar ramos aleatoriamente.

### 5.3 Invalidação incremental

| Mudança | Recalcular | Preservar |
|---|---|---|
| Cor, roughness, saturação | Uniform/material | Grafo, malha, câmera |
| Mapa de casca | Textura/material | Grafo, copa e UV |
| Tamanho de folha | Órgãos e bounds afetados | Madeira e ramos |
| Densidade foliar | Distribuição e LOD de folhas | Grafo lenhoso |
| Comprimento/curvatura de ramo | Subárvore afetada, órgãos, bounds | Nós não afetados |
| Seed/espécie | Pipeline inteiro | Preferências de viewport |
| Vento | Uniforms/estado de animação | Geometria base e receita estática |
| LOD | Representação a partir do mesmo grafo | Âncoras, pivô e identidade visual |

Implementar cache com chave canônica `{stage, version, inputs, seed, quality}`; limite por bytes, LRU, contagem de referências, dispose de geometria/textura e telemetria de acerto. Separar cache de CPU e GPU. Registrar versões de algoritmos e schema em metadados exportados.

## 6. Personalização: especificação de parâmetros

Todos os intervalos abaixo são propostas de UI, não limites biológicos. Definir unidades SI, passos coerentes, validação por espécie, restrições cruzadas, fallback para receitas antigas e tooltip que explique efeito. Ocultar controles incompatíveis, não apenas desabilitar silenciosamente. Presets botânicos podem usar intervalos menores; modo artístico pode permitir extrapolação explicitamente.

| Grupo | Controles propostos | Unidade / contrato |
|---|---|---|
| Identidade | espécie, cultivar artístico, seed, preset, estilo, perfil qualidade | IDs estáveis e versão |
| Porte | altura, largura, profundidade, escala global, proporção copa/tronco | m e razões positivas |
| Hábito | árvore, multicaules, ereto, rasteiro, pendente, cônico, guarda-chuva | enum de estratégia |
| Crescimento | idade contínua, vigor, estágios, ritmo, dormência | 0–1 artístico + enum |
| Tronco | raio basal, taper, conicidade, sinuosidade, inclinação, torção | m, 0–1, graus |
| Madeira | flare, sulcos, bifurcação, cicatrizes, galhos mortos, cavidades | máscara e pesos; restrição de malha |
| Raízes | número, comprimento, direção, exposição, ancoragem, raízes tabulares | m, contagem, vetor |
| Ramificação | níveis, número/ordem, ângulo, comprimento relativo, entrenó, tropismo | contagem, graus, m |
| Distribuição | filotaxia alterna/oposta/verticilada, divergência, jitter, frequência | enum, graus, 0–1 |
| Copa | envelope, lobos, abertura, densidade, profundidade, lacunas, assimetria | razão e controle normalizado |
| Espaço | atratores, luz direcional, obstáculos, poda, volume negativo | gizmos e campos espaciais |
| Folha | comprimento, largura, lobos, serrilha, ponta, pecíolo, curvatura, nervuras | m, contagens e curvas |
| Folhagem | distribuição axial, inclinação, rotação, cobertura, colisão, aging | graus e pesos |
| Flores | corola, pétalas, diâmetro, tubo, ruffle, cálice, estames, pistilo | m, contagem, proporção |
| Inflorescência | panícula, umbela, racemo, espiga, capítulo, mophead/lacecap, cacho | estratégias de distribuição |
| Estágio floral | botão, abertura, floração, pós-florada, queda | 0–1 e calendário |
| Arbustos | número de hastes, dispersão basal, estrato, perfil preenchimento inferior | m, contagem, pesos |
| Poda | altura de corte, forma esfera/cilindro/caixa, borda irregular, rebrote | SDF/máscara e tolerância |
| Materiais | paleta, variação por órgão, textura, roughness, normal, relevo, transmissão | cores, escala, 0–1 |
| Casca | família visual, fissuras, fibras, líquen, musgo, descamação, envelhecimento | máscaras e escalas |
| Fenologia | estação/meses, folhas caducas/perenes, estado seco/morto | perfil regional, não regra universal |
| Vento | direção, intensidade, rajada, fase, rigidez por nível, flutter | vetor, Hz, amplitude |
| LOD | automático/manual, alvo triângulos, limite draw calls, qualidade de atlas | orçamento por perfil |
| Exportação | unidades, pivô, eixos, mapas, LODs, colisão, formato | perfil Blender/Unity/Unreal/Web |

### 6.1 Edição avançada sem sobrecarregar a interface

- Modo básico: espécie, porte, estilo, seed, estágio, densidade, cor, qualidade.
- Modo avançado: acordeões por órgão, distribuição, curvas de taper e raio; parâmetros condicionais.
- Modo artista: seleção de ramo/órgão no viewport, pin de subárvores, lock de seed, poda por volume e handles 3D, duplicar ramo, força direcional, undo/redo, reset de grupo e comparar A/B.
- Presets personalizados e biblioteca local: favoritos, tags, busca, coleções, duplicar, salvar, importar/exportar, preview e metadados.
- Geração em lote: série de seeds, variações limitadas por locks, exportar ZIP com manifesto, thumbnails e relatório de orçamento. Não iniciar lote pesado sem confirmação no app.

## 7. Identidade botânica e biblioteca de modelos

![Silhuetas esquemáticas de árvores e arbustos](assets/silhuetas.svg)

Ilustrações vetoriais originais de estudo de forma; não são fotos, renderizações reais do Flora Gen nem identificação taxonômica. Uma ficha final de cada perfil deve ter nome científico aceito, referência botânica, imagens licenciadas do hábito, casca, folha e flor/fruto, variação de idade, arquitetura de ramos e presets medidos. O nome popular pode representar várias espécies. O catálogo abaixo diferencia presets artísticos de espécies identificadas.

### 7.1 Árvores: catálogo proposto

| Modelo / táxon indicativo | Estado | Prioridade | Direção de implementação |
| --- | --- | --- | --- |
| Carvalho (Quercus spp.) | Base existente | P0 | Copa larga, eixo robusto e folha lobada; aprovar uma espécie de referência |
| Salgueiro (Salix spp.) | Base existente | P0 | Ramos pendentes com gravidade, sprays estreitos |
| Bordo (Acer spp.) | Base existente | P0 | Folha palmada, ramificação e variação outonal |
| Bétula (Betula spp.) | Base existente | P0 | Copa leve, casca clara e marcas horizontais |
| Ipê-amarelo (Handroanthus spp.) | Preset existente | P0 | Flor tubular e copa em florada; validar táxon |
| Ipê-rosa (Handroanthus/Tabebuia spp.) | Preset existente | P0 | Florada rosa e diferenciação do hábito |
| Ipê-roxo (Handroanthus spp.) | Preset existente | P0 | Cachos roxos e perfil específico |
| Ipê-branco (Tabebuia spp.) | Preset existente | P0 | Pétalas claras e arquitetura própria |
| Jacarandá-mimoso (Jacaranda mimosifolia) | Novo perfil | P2 | Folha bipinada e panícula; fonte R26 |
| Flamboyant (Delonix regia) | Novo perfil | P2 | Copa larga em guarda-chuva, folíolos e flores grandes |
| Cerejeira ornamental (Prunus spp.) | Novo perfil | P2 | Florada em ramos, botão e pós-florada |
| Magnólia (Magnolia spp.) | Novo perfil | P2 | Flores grandes e folhas largas |
| Paineira (Ceiba speciosa) | Novo perfil | P2 | Tronco volumoso, espinhos e copa irregular |
| Sibipiruna (Cenostigma pluviosum) | Novo perfil | P2 | Folha composta e copa urbana |
| Oitizeiro (Moquilea tomentosa) | Novo perfil | P2 | Copa densa arredondada e folhas alongadas |
| Manacá-da-serra (Pleroma mutabile) | Novo perfil | P2 | Gradiente floral de estágios e hábito ornamental |
| Figueira (Ficus spp.) | Nova estratégia parcial | P2 | Raízes aéreas opcionais, copa ampla |
| Mangue-vermelho (Rhizophora mangle) | Nova estratégia de raiz | P2 | Raízes escora e ambiente opcional |
| Baobá (Adansonia spp.) | Novo perfil | P2 | Tronco muito espesso, ramos radiais |
| Oliveira (Olea europaea) | Novo perfil | P2 | Tronco retorcido, folhas estreitas acinzentadas; fruto adiado |
| Álamo (Populus spp.) | Novo perfil | P2 | Hábito estreito e copa vertical |
| Eucalipto (Eucalyptus spp.) | Novo perfil | P2 | Tronco alto, casca descamante e folhas pendentes |
| Acácia tipo savana | Perfil artístico | P2 | Copa achatada, galhos espaçados; selecionar espécie |
| Pinheiro (Pinus spp.) | Nova família coníferas | P2 | Eixos por verticilo, agulhas em fascículos |
| Abeto (Abies spp.) | Coníferas | P2 | Copa cônica, agulhas e ramos em níveis |
| Pícea (Picea spp.) | Coníferas | P2 | Copa cônica e ramos pendentes |
| Cipreste (Cupressus spp.) | Coníferas | P2 | Forma colunar e escamas |
| Araucária (Araucaria angustifolia) | Coníferas | P2 | Verticilos e copa adulta em guarda-chuva; fonte R27 |
| Sequoia (Sequoia spp.) | Coníferas | P2 | Porte monumental, taper e casca |
| Palmeira-leque (Licuala spp.) | Nova família palmeiras | P2 | Estipe e frondes palmadas |
| Coqueiro (Cocos nucifera) | Palmeiras | P2 | Estipe inclinado e frondes pinadas; frutos opcionais futuros |
| Palmeira imperial (Roystonea spp.) | Palmeiras | P2 | Estipe vertical e coroa de frondes |
| Bambu (Bambusoideae) | Nova família graminoide | P3 | Colmos segmentados e touceira; não árvore botânica |
| Árvore morta / snag | Variante transversal | P1 | Eixo quebrado, ausência de folhas, cicatrizes e galhos mortos |
| Bonsai | Variante artística | P3 | Poda, raiz exposta, proporções e edição por nó |

### 7.2 Arbustos: catálogo proposto

| Modelo / táxon indicativo | Estado | Prioridade | Direção de implementação |
| --- | --- | --- | --- |
| Arredondado | Tipo existente | P0 | Copa multicaules; refinar base e vazios |
| Rasteiro | Tipo existente | P0 | Crescimento lateral e contato com solo |
| Vertical | Tipo existente | P0 | Estrutura ereta; controlar taper |
| Cerca viva | Tipo existente | P0 | Refinar volume, não confundir com cerca contínua |
| Azaleia (Rhododendron indicum) | Perfil existente | P0 | Funil floral, folha e botão; R24 |
| Hortênsia (Hydrangea macrophylla) | Perfil existente | P0 | Mophead/lacecap, sépalas e folhas serradas; R25 |
| Buxinho (Buxus sempervirens) | V2 existente | P0 | Folhas opostas, topo/basal, reduzir tris; R23 |
| Buxinho topiário | Variante | P1 | Esfera, cone, cubo, podas compostas e bordas |
| Hortênsia paniculada (Hydrangea paniculata) | Novo perfil | P2 | Panícula cônica, sépalas e flores férteis |
| Lavanda (Lavandula spp.) | Novo perfil | P2 | Touceira, folhas estreitas e espigas; R29 |
| Alecrim (Salvia rosmarinus) | Novo perfil | P2 | Ramos arqueados e folhas estreitas |
| Junípero rasteiro (Juniperus horizontalis) | Nova política de órgão | P2 | Cobertura lateral e folhagem escamosa; R28 |
| Junípero ereto (Juniperus spp.) | Novo perfil | P2 | Hábito cônico e sprays finos |
| Hibisco (Hibiscus rosa-sinensis) | Novo perfil | P2 | Corola grande e coluna estaminal |
| Roseira (Rosa spp.) | Novo perfil | P2 | Ramos arqueados, acúleos e corola em camadas |
| Camélia (Camellia spp.) | Novo perfil | P2 | Folhas lustrosas e flores sobre ramos |
| Gardênia (Gardenia jasminoides) | Novo perfil | P2 | Folha brilhante, flor clara |
| Lantana (Lantana camara) | Novo perfil | P2 | Cachos de floretes e variação de cor |
| Ixora (Ixora spp.) | Novo perfil | P2 | Inflorescência terminal e folhas em pares |
| Pingo-de-ouro (Duranta erecta) | Novo perfil | P2 | Porte podável e folhas amarelo-verdes |
| Loropétalo (Loropetalum chinense) | Novo perfil | P2 | Ramos arqueados, folha e pétalas estreitas |
| Berbéris (Berberis spp.) | Novo perfil | P2 | Porte compacto, espinhos opcionais |
| Espiréia (Spiraea spp.) | Novo perfil | P2 | Ramos arqueados e grupos de flores pequenas |
| Forsítia (Forsythia spp.) | Novo perfil | P2 | Florada amarela nos eixos e ramos arqueados |
| Hebe (Veronica spp.) | Novo perfil | P2 | Folha compacta e inflorescências em espigas |
| Buganvília (Bougainvillea spp.) | Nova estratégia trepadeira | P3 | Brácteas, guias, suporte e ramos longos |
| Urze (Erica/Calluna spp.) | Novo perfil | P2 | Porte baixo, folhas finas e pequenas flores |
| Agave (Agave spp.) | Nova família roseta | P3 | Folhas suculentas radiais; não arbusto botânico |
| Cerca viva modular | Gerador de composição | P3 | Segmento, canto, fim, repetição sem costuras |
| Arbusto seco/morto | Variante transversal | P1 | Hastes, perda de folha, cores e galhos quebrados |

**Critério de expansão:** uma espécie é um perfil de dados quando a estratégia existente reproduz seu hábito. Uma nova família de gerador só se justifica quando a arquitetura/órgão exige mecanismo distinto (por exemplo, palmeira, conífera, liana ou bambu). Ipês de cores distintas não devem ser tratados automaticamente como meros recolors da mesma espécie; registrar o perfil taxonômico depois de pesquisa específica.

### 7.3 Atlas de órgãos e referências fotográficas

![Biblioteca de folhas, agulhas, flores e inflorescências](assets/orgaos.svg)

| Referência | O que observar | Acesso |
|---|---|---|
| Buxinho | Folha oposta simples, copa compacta, clareiras internas, poda | [NC State: Buxus sempervirens](https://plants.ces.ncsu.edu/plants/buxus-sempervirens/) |
| Azaleia | Hábito, ramos finos, flor e botão | [NC State: Rhododendron indicum](https://plants.ces.ncsu.edu/plants/rhododendron-indicum/) |
| Hortênsia | Folhas opostas serradas, mophead e lacecap | [NC State: Hydrangea macrophylla](https://plants.ces.ncsu.edu/plants/hydrangea-macrophylla/) |
| Jacarandá | Folhas bipinadas e panículas florais | [Kew: Jacaranda mimosifolia](https://powo.science.kew.org/taxon/urn%3Alsid%3Aipni.org%3Anames%3A130936-2/general-information), [galeria Wikimedia](https://commons.wikimedia.org/wiki/Jacaranda_mimosifolia) |
| Araucária | Silhueta adulta, disposição dos ramos | [Kew: galeria](https://powo.science.kew.org/taxon/urn%3Alsid%3Aipni.org%3Anames%3A17518-2/images), [PhyloPic: silhueta](https://www.phylopic.org/images/ca78afa0-16e0-417d-bae9-65899c8d0a31/araucaria-angustifolia) |
| Junípero rasteiro | Cobertura lateral e folhagem fina | [NC State: Juniperus horizontalis](https://plants.ces.ncsu.edu/plants/juniperus-horizontalis/) |
| Lavanda | Porte e espigas sobre hastes | [NC State: Lavandula](https://plants.ces.ncsu.edu/plants/lavandula/) |

Referências visuais externas selecionadas (dependem de conexão; as ilustrações próprias do relatório funcionam offline):

- [Jacaranda mimosifolia tree.jpg](https://commons.wikimedia.org/wiki/File:Jacaranda_mimosifolia_tree.jpg), Sandhiya Rangasami, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Jacaranda mimosifolia flowers.jpg](https://commons.wikimedia.org/wiki/File:Jacaranda_mimosifolia_flowers.jpg), Bidgee, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- [Araucaria angustifolia, silhueta](https://www.phylopic.org/images/ca78afa0-16e0-417d-bae9-65899c8d0a31/araucaria-angustifolia), LeonardoG (fotografia) e T. Michael Keesey (vetorização), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

Licenciamento: não incorporar fotos de terceiros como texturas/atlas comerciais sem conferir a licença por arquivo. Fotos NC State variam de licença; algumas têm restrições NC/ND. Usar referências para observação, criar mapas próprios e guardar autor, licença, origem, revisão e modificações em manifesto de assets.

## 8. Direção artística e realismo

| Estilo existente | Melhorias específicas | Aceite |
|---|---|---|
| Stylized HQ / Stylized denso | Madeira orgânica, folhas com variação, materiais de dupla face, claros/escuros naturais | Reconhecível em quatro vistas, detalhe sem placas opacas |
| Cartoon Cozy | Copas volumétricas suaves, lobos com hierarquia, proporção expressiva, paleta controlada | Leitura clara com silhueta forte e orçamento menor |
| Low Poly Faceted | Facetas intencionais, agrupamento de cor, silhueta simplificada, folhas econômicas | Nenhum defeito de normais; preservar identidade à distância |
| Hand Painted | Pinceladas na direção da fibra/nervura, pigmento, atlas original, variação controlada | Sem repetição evidente e sem ruído excessivo |
| Toon Fantasy | Faixas de luz, saturação, outline opcional, cores por órgão, sombra estável | Transições previsíveis, fallback exportável |
| Voxel | Grade comum, greedy meshing, faces internas eliminadas, LOD por resolução | Sem cracks e sem deformação de blocos incoerente |
| Retro PS1 | Textura pixelada, paleta quantizada, geometria econômica, precisão configurável | Estilo consistente; efeitos de perspectiva/vertex snapping opcionais |

### 8.1 Madeira, ramos e raízes

Usar taper contínuo por ordem, frames de transporte paralelo para curvas, UV longitudinal e seções adaptativas. Evitar torção súbita da costura, autointerseção, faces degeneradas e ilhas de fusão. Comparar sweep com união implícita restrita às junções; uma superfície de distância global em alta resolução tem custo que cresce rapidamente com a resolução volumétrica. Raízes devem seguir superfície/volume de solo, com ancoragem estável e opções de exposição. Investigar colisão geométrica leve antes de aplicar física complexa.

### 8.2 Folhas, flores e materiais

- Criar perfil paramétrico de folha com contorno, nervura central, nervuras secundárias, serrilha, pecíolo, torção e curvatura; reutilizar perfis de órgãos em várias espécies.
- Separar folhas compostas de folhas simples; filotaxia e hierarquia de folíolos, não apenas multiplicação aleatória de planos.
- Modelar agulhas/escamas e frondes por módulo; folhas largas exigem ajuste de normais, UV e distribuição.
- Flor: cálice, corola, estames e pistilo opcionais; níveis de detalhe, botão a flor aberta, senescência, pétalas sem interseções graves.
- Hortênsia: distinguir flores férteis e sépalas vistosas; modos mophead/lacecap, folhas opostas serradas. Azaleia: flor tubular/funil e botão, variação de pétala. Buxinho: pares opostos, internódios curtos e abertura seletiva da copa. Fontes R23–R25.
- Atlas de folhas e cachos: albedo+alpha, normal, roughness, máscara de transmissão e depth opcional; padding e dilatação para mipmap, controlar espaço de cor. Base color em sRGB; mapas de dados em linear.
- Evitar confundir `KHR_materials_transmission` (transmissão de material glTF) com aproximação de luz atravessando folha. Exportar material PBR compatível e registrar o shader específico como extensão/metadado opcional.

## 9. Performance e LOD

![Pirâmide de LOD e representações](assets/lod.svg)

### 9.1 Orçamentos iniciais para experimentos

Os números abaixo são **metas de engenharia propostas**, não garantias e não limites universais. Medir um único asset e cenas com muitos assets. Perfil Hero é opt-in; definir limites considerando material, estilo e plataforma. Os alvos econômicos devem ser refinados após benchmark em hardware real.

| Perfil | LOD0 | LOD1 | LOD2 | LOD3 opcional |
|---|---:|---:|---:|---:|
| Árvore Game | 5–15 mil tris | 1,5–5 mil | 300–1.500 | 2–24 |
| Árvore Hero | 15–40 mil | 4–12 mil | 800–2.500 | 2–24 |
| Arbusto Game | 2–8 mil | 500–2 mil | 100–500 | 2–24 |
| Arbusto Hero | 8–30 mil | 2–5 mil | 200–1.200 | 2–24 |

Cada LOD deve preservar base, escala, contorno, cor média e âncoras relevantes. Definir distância por tamanho projetado em pixels, com histerese. Exemplo de metas de transição a calibrar: LOD0 acima de 300 px, LOD1 100–300 px, LOD2 30–100 px, LOD3 abaixo de 30 px; usar faixa de histerese de 10–20% e medir popping. Para hero e VFX, permitir desativar LOD automático.

### 9.2 Plano de otimização em ordem de investimento

1. **Instrumentar:** medir geração por estágio, p50/p95, frame time CPU/GPU quando disponível, triângulos, draw calls, memória aproximada de buffers/texturas, tamanho de export e long tasks.
2. **Isolar trabalho:** worker para grafo/mesh/bake, buffers transferíveis, request ID monotônico, debounce, preview leve durante drag, resultado final quando soltar; descartar resultado obsoleto e liberar buffers.
3. **Invalidar menos:** caches de geometria, atlas e materiais; editar uniform sem rebuild; coalescer eventos; usar `ResizeObserver` e render sob demanda quando imóvel.
4. **Reduzir geometria:** segmentação adaptativa de sweep, podar ramos pouco relevantes, simplificação preservando atributos, substituir órgãos por sprays e depois impostores; usar buffers indexados.
5. **Reduzir draw calls:** batch por material, instancing de órgãos ou modelos repetidos e agrupamento por blocos espaciais. Comparar merge e instancing; usar export compatível.
6. **Reduzir pixel cost:** atlas alpha mask, cards ajustados ao contorno, reduzir sobreposição, sombras por distância/qualidade, pixel ratio adaptativo, limitar luzes e resolução de sombra.
7. **Mover animação:** vento no vertex shader com peso por hierarquia, fases por seed, flexão principal e flutter; adaptar shader de profundidade/sombra. Manter fallback CPU/desligado e bounds conservadores.
8. **Distribuição:** GLB, compressão meshopt, KTX2, carregamento sob demanda, divisão de chunks e cache de downloads. Não confundir tamanho de download e memória descomprimida.

A versão instalada é Three.js r128. Documentação atual (R14) não é garantia de disponibilidade nessa versão. `BatchedMesh`, APIs de WebGPU, extensões e métodos modernos devem entrar somente após spike de compatibilidade, upgrade incremental, revisão de shaders/cores, testes visuais e rollback. Não atualizar Three.js junto com a primeira correção de CI.

### 9.3 Protocolo de benchmark reproduzível

| Cenário | Configuração fixa | Métricas |
|---|---|---|
| B01 — geração | Carvalho, ipê, buxinho, azaleia, hortênsia; 5 seeds; LOD0–2 | p50/p95 por estágio; bytes; tris |
| B02 — edição | 30 mudanças de altura/densidade; 30 de material; mesmos parâmetros | latência input→preview/final, long tasks, cancelamentos |
| B03 — viewport | 1 asset, 30 s, vento off/on, 1280×720 e 1920×1080 | FPS, frame time p95, calls, tris, GPU time se disponível |
| B04 — composição | 100, 500, 1.000 instâncias; mesma câmera e distribuição | culling, calls, overdraw, memória e FPS |
| B05 — vazamento | 100 trocas de preset/estilo, GC observado quando possível | contagem de recursos e tendência de memória |
| B06 — export | 5 presets, OBJ/GLB, mapas, LODs | tempo, bytes, reimportação, bounds e materiais |
| B07 — mobile | aparelho real + perfil desktop integrado; touch, DPR variável | latência, estabilidade térmica, frame time |

Procedimento: registrar commit, versão Three.js/Node/navegador, hardware, sistema, resolução, DPR, sombra e seed; aquecer, executar pelo menos 30 amostras para latência e três repetições por cenário; separar geração, upload e render. Não usar benchmark Canvas/Node como prova de FPS. Métricas GPU assíncronas só quando disponíveis e válidas; registrar fallback. Guardar CSV/JSON, capturas e critérios com commit.

### 9.4 Metas propostas de experiência

| Métrica | Meta inicial |
|---|---|
| Feedback ao arrastar | prévia p95 ≤ 100 ms; degradação explícita para Hero |
| Geração final Game | p95 ≤ 500 ms em desktop de referência, após aquecimento |
| Viewport desktop | p95 frame ≤ 16,7 ms no cenário B03 Game (60 FPS aproximados) |
| Viewport móvel | p95 frame ≤ 33,3 ms no cenário B03 Game (30 FPS aproximados) |
| Long tasks | minimizar tarefas de main thread > 50 ms durante edição |
| Memória | sem crescimento monotônico após ciclo de 100 trocas; quantificar baseline |
| LOD | nenhuma alteração de pivô; erro de silhueta projetada acordado por espécie |

![Orçamento temporal por frame](assets/frame.svg)

Essas metas são hipóteses a revisar após medir dispositivos alvo. Não prometer 60 FPS com qualquer quantidade de plantas. A instrumentação deve permitir selecionar qualidade conforme o orçamento, sem degradar silenciosamente exportações.

## 10. UI/UX — design system oficial da suíte

![Estrutura do editor proposto](assets/interface.svg)

Preservar a interface do [Polycraft main](https://github.com/raillen/polycraft/blob/4462af6dd8833477a2666338237ef4fe9604308b/index.html): tema claro, viewport com HUD, inspetor à direita, Inter, JetBrains Mono, Phosphor e acento índigo `#4338CA`. Em desktop: 408 px de inspetor a partir de 1024 px, 440 px a partir de 1280 px; mobile: divisão aproximada 48/52 dvh, rolagem independente. Em telas estreitas, ocultar ícones redundantes sem perder rótulos acessíveis. Este relatório segue a mesma paleta.

| Aba | Conteúdo |
|---|---|
| Modelos | categoria, busca, cards 16:9 reais, espécie, seed, estilo, presets salvos, versão avançada |
| Geometria | porte, tronco, raízes, ramificação, copa, estrutura botânica, poda, LOD |
| Aparência | folhagem, flores, estágio/idade/saúde, casca, paletas e materiais |
| Cena | luz, ambiente, vento, depuração, orçamento, mapas e importação/exportação avançada |

HUD: marca + métricas no topo esquerdo; material/iluminação no topo direito; câmera, grade, wireframe e vistas no canto inferior esquerdo; aleatório e OBJ/GLB no inferior direito. JSON e restaurar no cabeçalho do inspetor. Usar nomenclatura coerente entre apps. Expor somente ações funcionais. Atualização automática não deve impedir leitura do campo; manter Enter/Esc, aria-invalid, tablist acessível, navegação teclado e foco visível. Preservar ângulo de câmera em edição e reset explícito. Mobile: touch orbit/pan/pinch e evitar sobreposição de HUD.

### 10.1 Integração e persistência

A raiz do Flora Gen deve abrir vegetação, nunca imóveis. Manter compatibilidade de URLs `?props=trees` e `?props=shrubs` por adaptador; compartilhar shell e componentes entre categorias. Remover UI e dependências de construção apenas após mapear imports e regressões. Inicialmente copiar/adaptar tokens e componentes da referência; publicar biblioteca compartilhada depois da validação dos dois apps. Acessibilidade exige auditoria real e testes, não apenas alegação de conformidade.

## 11. Exportação e interoperabilidade

| Entrega | Conteúdo / requisitos |
|---|---|
| JSON de receita | schemaVersion, generatorId/version, seed, speciesProfile, parâmetros, estilo, LOD, overrides e unidades; round-trip canônico |
| OBJ legado | malha, UV e normal, nomes de materiais; manter nomes compatíveis; MTL e mapas opcionais |
| GLB base | geometria indexada, materiais PBR, texturas incorporadas, pivô no solo, alpha mask e bounds |
| GLB por LOD | arquivos separados ou convenção de nós LOD com manifesto; não presumir extensão LOD universal |
| Mapas | albedo+alpha, normal, roughness, depth/transmissão quando disponíveis; indicar espaço de cor |
| Metadados | dimensions, pivot, collision proxies, anchors, materialSlots, budgets, recipe hash, autoria/licença |
| Animação | export estático explícito; opção futura skinning/morph/bake e pesos de vento com shader adaptador por engine |
| Pacote de variações | ZIP, receitas, miniaturas, arquivos 3D, manifesto, licença dos assets incluídos |

GLB deve passar [glTF Validator](https://github.com/KhronosGroup/glTF-Validator), ser reimportado no Three.js e inspecionado em Blender. Comparar geometria/bounds, escala, UV, nomes, texturas, transparência e cor sob luz controlada; estilos não exportáveis devem exibir aviso e fallback. Documentar convenções de Unity/Unreal em testes reais antes de prometer compatibilidade.

## 12. Backlog acionável de melhorias

![Distribuição do backlog por prioridade](assets/backlog.svg)

IDs `FG-*` propostos, preservando a relação com NAT/SHR históricos. P0 = bloqueio/qualidade de base; P1 = consolidação; P2 = expansão; P3 = composição/experimentos. Esforço S/M/L é estimativa qualitativa, sem prazos. A lista é um plano, não tarefas já entregues. Critério de aceite é a evidência mínima; sempre executar as verificações do projeto.

| ID | Prio. | Melhoria | Esforço | Origem | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| FG-001 | P0 | CI: corrigir os cinco diagnósticos TS | S | NAT-01 | 48+ testes e build verdes, sem relaxar strict |
| FG-002 | P0 | Smoke test do Pages e rotas de árvores/arbustos | S | NAT-01 | Página publicada e WebGL inicializa sem erro |
| FG-003 | P0 | Matriz de receitas legadas e versão por estilo | M | NAT-01/19 | V1–V10/V1–V3 importam e exportam quando suportadas |
| FG-004 | P0 | Baseline artístico com cinco espécies e vistas fixas | M | NAT-03 | Capturas reais WebGL, seed/luz/commit registrados |
| FG-005 | P0 | Inventário de imports e remoção de interface de imóveis | M | NAT-17/18 | Raiz abre vegetação e rotas antigas funcionam |
| FG-006 | P0 | Studio shell Polycraft | M | NAT-17 | Layout, paleta, fontes, HUD e breakpoints equivalentes |
| FG-007 | P0 | Inspetor unificado de árvores e arbustos | M | NAT-02/17 | Mesmos componentes e abas, campos condicionais |
| FG-008 | P0 | Cards com thumbnails reais de presets | M | NAT-17 | Seleção, descrição, 16:9 e cache de miniaturas |
| FG-009 | P0 | Controles exatos e sliders padronizados | M | NAT-02 | Enter, Esc, erros, teclado e valores sincronizados |
| FG-010 | P0 | Feedback de estado e erro preservando modelo | S | NAT-02 | Receita inválida não perde última geometria válida |
| FG-011 | P0 | Regressões mobile e acessibilidade | M | NAT-17/19 | Toque, teclado, foco, sem sobreposição a 320px |
| FG-012 | P0 | Corrigir qualidade legada V2 e materiais | S | NAT-01 | Teste de material e geometria mantido |
| FG-013 | P0 | Aprovar sete estilos por categoria | L | NAT-04–12 | Matriz compatível e comparação visual |
| FG-014 | P1 | Schema de receitas versionado e migrações | M | NAT-18 | Round-trip, versões anteriores e erros claros |
| FG-015 | P1 | Sub-seeds por estágio e ID de nó | M | NAT-18 | Cor não altera estrutura; IDs estáveis |
| FG-016 | P1 | PlantGraph com eixos e âncoras | L | NAT-18 | Grafo independente de Three.js, árvore e arbusto |
| FG-017 | P1 | Adapters de geradores legados | M | NAT-18 | Fixtures antigas mantêm semântica |
| FG-018 | P1 | Registry de estratégias de ramificação | M | NAT-18 | Perfil escolhe algoritmo sem acoplar UI |
| FG-019 | P1 | SpeciesProfile e GrowthForm separados | M | NAT-12/24 | Perfil versionado e taxonomia/referências |
| FG-020 | P1 | Biblioteca de perfis de órgãos | M | NAT-05/12 | Reuso entre espécies com testes |
| FG-021 | P1 | Curvas de taper e perfil por ordem | M | NAT-04 | Raio contínuo e sem degeneração |
| FG-022 | P1 | Sweep adaptativo e frames estáveis | M | NAT-04/14 | Erro de forma e redução de segmentos medidos |
| FG-023 | P1 | Fusão lenhosa local nas junções | L | NAT-04/14 | Sem ilhas; comparar tempo e tris V8 |
| FG-024 | P1 | Raízes, flare e ancoragem | M | NAT-04 | Pivô no chão, sem flutuação |
| FG-025 | P1 | Grafo multicaules e perfil basal | M | NAT-12/SHR-02 | Base preenchida sem massa opaca |
| FG-026 | P1 | Filotaxia por espécie e distribuição | M | SHR-03 | Nós opostos/alternos/verticilados corretos |
| FG-027 | P1 | Folha paramétrica e atlas de nervuras | M | NAT-05 | Contorno/UV/normal válidos, vários formatos |
| FG-028 | P1 | Folhas compostas e folíolos | M | NAT-24 | Folha lógica agrupa folíolos estáveis |
| FG-029 | P1 | Colisão e clareiras de folhagem | M | NAT-05 | Menor interpenetração grosseira sem perder cobertura |
| FG-030 | P1 | Envelope da copa e atratores espaciais | M | NAT-04 | Vazios, assimetria e silhueta controláveis |
| FG-031 | P1 | Poda por volume e rebrote artístico | M | NAT-12 | Limites coerentes e receita determinística |
| FG-032 | P1 | Órgãos florais paramétricos | M | NAT-05 | Corola/cálice e estágios com fallback |
| FG-033 | P1 | Biblioteca de inflorescências | M | NAT-05/SHR-05 | Panícula, cacho, espiga, mophead e lacecap |
| FG-034 | P1 | Hortênsia mophead/lacecap | M | SHR-05 | Separar flores férteis/sépalas e validar LOD |
| FG-035 | P1 | Azaleia funil e botões | M | SHR-05 | Perfil floral reconhecível e costeado |
| FG-036 | P1 | Buxinho: interior e base adaptativos | M | NAT-12 | Close-up aprovado e budgets em LOD |
| FG-037 | P1 | Sprays híbridos com âncoras persistentes | M | NAT-14 | LOD estável e atlas válido |
| FG-038 | P1 | Bake de corolas e cachos multivista | L | NAT-05 | Comparar vistas, normal, alpha e custo |
| FG-039 | P1 | Biblioteca de paletas e variação por órgão | S | NAT-08 | Mudança de cor não regenera grafo |
| FG-040 | P1 | Materiais PBR e mapas em espaços de cor corretos | M | NAT-15 | Reimportação e iluminação consistente |
| FG-041 | P1 | Transmissão foliar de dupla face | M | NAT-15 | Comparação contra-luz e fallback exportável |
| FG-042 | P1 | Casca com fibras, musgo, líquen e cicatrizes | M | NAT-04 | UV sem costuras conspícuas e presets |
| FG-043 | P1 | Fenologia contínua por perfil | M | NAT-05 | Idade e estágios sem impor inverno a perenes tropicais |
| FG-044 | P1 | Estilos desacoplados de espécie e LOD | L | NAT-06–11 | Policy testável para cada estilo |
| FG-045 | P1 | Voxel: greedy meshing e faces internas | M | NAT-10 | Menos faces, sem lacunas |
| FG-046 | P1 | Retro: pixelização e paletas | S | NAT-11 | Controle e fallback documentados |
| FG-047 | P1 | Toon: bandas, sombra e outline opcional | M | NAT-09 | Luz previsível em quatro vistas |
| FG-048 | P1 | Hand Painted: fibras e pinceladas próprias | M | NAT-08 | Atlas original, escala e variação |
| FG-049 | P1 | Cartoon Cozy: lobos e silhueta | M | NAT-06 | Leitura clara com menos geometria |
| FG-050 | P1 | Low Poly: normais e paleta | M | NAT-07 | Facetas intencionais; regressões de geometria |
| FG-051 | P1 | Gizmos de seleção e override de ramo | L | NAT-02 | ID persistente, undo e invalidação seletiva |
| FG-052 | P1 | Histórico undo/redo e reset de grupo | M | NAT-17 | Receita e UI consistentes após 20 comandos |
| FG-053 | P1 | Biblioteca local de presets e favoritos | M | NAT-17 | Persistência e export/import de coleção |
| FG-054 | P1 | Locks e randomização parcial | M | NAT-02 | Seed parcial não altera grupo travado |
| FG-055 | P1 | Modo comparar A/B e métricas | M | NAT-03/13 | Vistas iguais, dados claros e export de comparação |
| FG-056 | P1 | Instrumentação por estágio e CSV | M | NAT-13 | p50/p95 e configuração por cenário |
| FG-057 | P1 | Workers, buffers transferíveis, cancelamento | L | NAT-13 | UI responsiva e resultado obsoleto descartado |
| FG-058 | P1 | Preview leve durante arraste | M | NAT-13 | Preview e final com feedback e orçamento |
| FG-059 | P1 | Cache por estágio e ciclo de vida | L | NAT-13 | Sem vazamentos em 100 trocas |
| FG-060 | P1 | LOD por erro e tamanho projetado | M | NAT-14 | Pivô/contorno, histerese e popping avaliados |
| FG-061 | P1 | Decimação com atributos e UVs | M | NAT-14 | Erro de silhueta e UV validados |
| FG-062 | P1 | Batch e instancing de órgãos | M | NAT-14 | Comparar calls e memória com merge |
| FG-063 | P1 | Alpha cutout, padding/mipmaps e overdraw | M | NAT-14 | Comparar GPU/qualidade e preservar cobertura |
| FG-064 | P1 | Vento hierárquico na GPU | L | NAT-15 | Base fixa, sombra e fases coerentes; fallback |
| FG-065 | P1 | Render sob demanda e perfil DPR/sombras | M | NAT-13 | Menos renders estáticos e frame time comparado |
| FG-066 | P1 | GLB base, validação e reimportação | L | NAT-16 | Validator, Three.js e Blender; materiais/pivô |
| FG-067 | P1 | OBJ+MTL e pacote de mapas | M | NAT-16 | Fallback e nomes consistentes |
| FG-068 | P1 | Manifesto LOD, metadados e colisão | M | NAT-16/18 | JSON com arquivos, bounds, escala e anchors |
| FG-069 | P1 | Experimento meshopt/KTX2 | M | NAT-16 | Medir bytes, decodificação, qualidade e memória |
| FG-070 | P1 | Teste de upgrade Three.js em branch separada | L | NAT-15/16 | Paridade visual, rollback e APIs verificadas |
| FG-071 | P1 | CI visual e de regressão por perfil | M | NAT-19 | Fixtures, capturas fixas e revisão explícita |
| FG-072 | P2 | Coníferas e agulhas/escamas | L | NAT-20 | Pinheiro, abeto, araucária com arquitetura própria |
| FG-073 | P2 | Palmeiras e frondes | L | NAT-23 | Estipe, pinada/palmada e LOD |
| FG-074 | P2 | Jacarandá e flamboyant | M | NAT-24 | Folha composta, silhueta e florada aprovadas |
| FG-075 | P2 | Árvores brasileiras ornamentais | L | NAT-24 | Paineira, sibipiruna, oiti e manacá com fichas |
| FG-076 | P2 | Árvores temperadas adicionais | L | NAT-24 | Cerejeira, magnólia, álamo e oliveira sem fruto |
| FG-077 | P2 | Árvores com raízes especializadas | L | NAT-24 | Figueira e mangue; sem erro de ancoragem |
| FG-078 | P2 | Arbustos floríferos adicionais | L | NAT-12/24 | Hibisco, rosa, camélia, ixora, lantana |
| FG-079 | P2 | Arbustos de folhagem e rasteiros | L | NAT-12/24 | Lavanda, alecrim, junípero, berberis |
| FG-080 | P2 | Topiaria e perfil de poda | M | NAT-21 | Esfera, cone, cerca e cantos |
| FG-081 | P2 | Folhagens e flores independentes | L | NAT-20/23 | Reutilizar órgãos; geradores separados por hábito |
| FG-082 | P2 | Exportação em lote de variações | M | NAT-16 | ZIP com receitas, previews, manifesto e orçamento |
| FG-083 | P3 | Impostor multivista e sombra distante | L | NAT-14 | LOD3, erro de paralaxe e GPU medidos |
| FG-084 | P3 | Cercas vivas modulares | L | NAT-21 | Segmentos, curva, canto e conectores |
| FG-085 | P3 | Composição instanciada em chunks | L | NAT-26 | 100/500/1000 assets em B04, culling |
| FG-086 | P3 | Distribuição por bioma e inclinação | L | NAT-26 | Seed, espaçamento, filtros e máscaras |
| FG-087 | P3 | Bambu, gramíneas, samambaias e suculentas | L | NAT-20/23 | Geradores específicos; não duplicar árvore |
| FG-088 | P3 | Trepadeiras, suportes e crescimento | L | NAT-23 | Interação com volume e âncoras |
| FG-089 | P3 | L-systems avançados e crescimento auto-organizado | L | NAT-18 | Spike comparado à estratégia paramétrica |
| FG-090 | P3 | Timeline de crescimento e estações | L | NAT-15/25 | Transições, estados e limites documentados |
| FG-091 | P3 | Integração com hub e SDK de assets | L | NAT-18/26 | Contrato estável em dois apps, sem acoplamento |
| FG-092 | P3 | Pomar (adiado, fora do primeiro escopo) | L | NAT-25 | Reavaliar apenas após autorização de escopo |

## 13. Roadmap por entregas e dependências

| Marco | Escopo | Gate de saída |
|---|---|---|
| M0 — Aplicativo saudável | CI, deploy, smoke de rotas e baseline WebGL | testes/typecheck/build verdes; URL funcional; capturas reais registradas |
| M1 — Editor independente | Shell Polycraft, catálogo e inspetor; árvores/arbustos; receitas | navegação, edição, exportação, mobile/teclado sem regressão |
| M2 — Fundação botânica | grafo, sub-seeds, órgãos, perfis e adapters | paridade legada; cache e testes determinísticos |
| M3 — Qualidade e performance | estilos, materiais, LOD, workers, métricas, GLB | gates B01–B07, comparação visual, export round-trip |
| M4 — Biblioteca | coníferas, tropicais, arbustos botânicos e topiaria | cada perfil com ficha, referências, vistas e orçamento aprovado |
| M5 — Ecossistema | grupos, cerca modular, biomas, integração com hub | interoperabilidade, instancing, composição e versionamento |

Não misturar os marcos em um megacommit. Fazer uma entrega pequena por mecanismo com regressões e evidência; manter a pesquisa separada do status efetivo. M0 precede M1; M2 pode avançar por adapters, mas M4 depende dos contratos M2 e dos orçamentos M3. Usar os IDs do backlog para issues e atualizar o roadmap apenas quando a evidência estiver disponível.

## 14. Estratégia de testes e critérios de aprovação

| Camada | Verificar |
|---|---|
| Unidade | seeds, filotaxia, distribuição, curvas, envelope, unidades, schema, invalidação |
| Propriedades | posições/normais/UV finitas, índices válidos, áreas não nulas, pivô, bounds, determinismo |
| Integração | todos os geradores legados, estilos suportados, LODs e importação/exportação; dependências entre estágios |
| Visual | capturas reais WebGL frente/lado/trás/topo/¾/close, luz e seed fixas; revisão humana de silhueta |
| Interação | slider, edição precisa, Enter/Esc, undo/redo, teclado, toque, troca de espécie e falha de geração |
| Performance | B01–B07; baseline versionado, limites calibrados, comparação sem flakiness de CI compartilhada |
| Exportação | validação glTF, round-trip, mapa alpha, escalas, pivô, fallback e colisões |
| CI | `npm ci`, `npm test`, `npm run build`, smoke browser, publicação somente após checks |

Baseline visual: escolher carvalho, ipê-amarelo, buxinho, azaleia e hortênsia; testar todos os estilos compatíveis em ao menos um LOD e cinco seeds por família no núcleo; usar matriz reduzida pairwise para UI e ampliar casos críticos. Capturas não devem ser atualizadas automaticamente apenas para fazer o teste passar. Para aceitação de nova espécie, criar ficha e comparar com referências de hábito, folha, ramo e fase floral; avaliar 1) silhueta, 2) arquitetura, 3) órgãos, 4) material, 5) custo, 6) consistência entre LODs, 7) exportação.

## 15. Fontes e trilha de evidências

Pesquisa web consultada em 28/11/2026. Priorizadas publicações científicas, documentação oficial, normas de formatos e instituições botânicas. Links para páginas e publicações originais; não foi reproduzido o texto integral de fontes externas. Algumas referências são históricas e orientam algoritmos, não suporte de APIs atuais.

| ID | Referência | Uso |
| --- | --- | --- |
| R01 | [Prusinkiewicz e Lindenmayer, The Algorithmic Beauty of Plants (1990)](https://www.algorithmicbotany.org/papers/) | Gramáticas, árvores, filotaxia e órgãos; livro |
| R02 | [Weber e Penn, Creation and Rendering of Realistic Trees (1995)](https://courses.cs.duke.edu/cps124/fall02/resources/p119-weber.pdf) | Árvores paramétricas; paper indicado, referência bibliográfica |
| R03 | [Prusinkiewicz et al., Modeling plant development with L-systems (2018)](https://algorithmicbotany.org/papers/modeling-plant-development-with-l-systems.html) | Crescimento e comunicação |
| R04 | [Runions, Lane e Prusinkiewicz, Modeling Trees with a Space Colonization Algorithm (2007)](https://www.algorithmicbotany.org/papers/colonization.egwnp2007.large.pdf) | Atratores espaciais; paper indicado, referência bibliográfica |
| R05 | [Palubicki et al., Self-organizing tree models for image synthesis (2009)](https://algorithmicbotany.org/papers/selforg.sig2009.html) | Auto-organização de arquitetura |
| R06 | [Barthélémy e Caraglio, Plant Architecture (2007)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949/) | Morfologia, eixos e arquitetura |
| R07 | [OpenAlea — Modelling](https://openalea.readthedocs.io/en/latest/packages/modelling.html) | MTG, L-Py, PlantGL |
| R08 | [Unity — SpeedTree Modeler 10: Modeling](https://docs.unity.com/en-us/speedtree-modeler/10/modeling) | Edição procedural e por nó, forças, estações |
| R09 | [Unity — SpeedTree Modeler 10: Level of detail](https://docs.unity.com/en-us/speedtree-modeler/10/level-of-detail) | LOD por relevância e transições |
| R10 | [Tiago Sousa, GPU Gems 3: Vegetation Procedural Animation and Shading in Crysis](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) | Flexão principal e detalhe foliar |
| R11 | [Renaldas Zioma, GPU Gems 3: GPU-Generated Procedural Wind Animations for Trees](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees) | Hierarquia, instancing e vento GPU |
| R12 | [GPU Gems 3: Next-Generation SpeedTree Rendering](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-4-next-generation-speedtree-rendering) | Sombra, iluminação bilateral e cobertura alpha |
| R13 | [Khronos — glTF 2.0 Specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) | PBR, alpha e contrato de exportação |
| R14 | [Three.js — GLTFExporter (documentação atual)](https://threejs.org/docs/pages/GLTFExporter.html) | Verificar disponibilidade em r128 |
| R15 | [Khronos — KHR_texture_basisu](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_texture_basisu/README.md) | KTX2/Basis |
| R16 | [Khronos — EXT_meshopt_compression](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Vendor/EXT_meshopt_compression/README.md) | Compressão de buffers |
| R17 | [meshoptimizer — gltfpack](https://github.com/zeux/meshoptimizer/blob/master/gltf/README.md) | Simplificação e compressão |
| R18 | [MDN — Using Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) | Transferência de ArrayBuffers |
| R19 | [MDN — WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) | Medição e cuidados com GPU |
| R20 | [Blender Manual — Sapling Tree Gen](https://docs.blender.org/manual/en/3.6/addons/add_curve/sapling.html) | Interface de parâmetros e árvore |
| R21 | [Dan Greenheck — EZ-Tree](https://github.com/dgreenheck/ez-tree) | Referência de gerador Three.js |
| R22 | [PlantGen — Library](https://plantgen.io/library/) | Catálogo por forma de crescimento; ferramenta em desenvolvimento |
| R23 | [NC State Extension — Buxus sempervirens](https://plants.ces.ncsu.edu/plants/buxus-sempervirens/) | Folhas, hábito e fotos |
| R24 | [NC State Extension — Rhododendron indicum](https://plants.ces.ncsu.edu/plants/rhododendron-indicum/) | Hábito e florada |
| R25 | [NC State Extension — Hydrangea macrophylla](https://plants.ces.ncsu.edu/plants/hydrangea-macrophylla/) | Mophead, lacecap e folhas |
| R26 | [Kew — Jacaranda mimosifolia](https://powo.science.kew.org/taxon/urn%3Alsid%3Aipni.org%3Anames%3A130936-2/general-information) | Descrição botânica |
| R27 | [Kew — Araucaria angustifolia](https://powo.science.kew.org/taxon/17518-2) | Taxonomia e distribuição |
| R28 | [NC State Extension — Juniperus horizontalis](https://plants.ces.ncsu.edu/plants/juniperus-horizontalis/) | Hábito de crescimento |
| R29 | [NC State Extension — Lavandula](https://plants.ces.ncsu.edu/plants/lavandula/) | Referência botânica e fotos |
| R30 | [3D modeling and reconstruction of plants and trees: A cross-cutting review (2022)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8987840/) | Panorama multidisciplinar |
| R31 | [OpenAlea: a visual programming and component-based software platform for plant modelling (2008)](https://doi.org/10.1071/FP08084) | Arquitetura componível |
| R32 | [Three.js — Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) | Avaliar atualização incremental da r128 |

### Fontes internas

- I01 — [ENTREGA_ARVORES.md](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/docs/props/ENTREGA_ARVORES.md): versões, métricas e limites históricos.
- I02 — [PESQUISA_ARBUSTOS.md](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/docs/props/PESQUISA_ARBUSTOS.md): perfis, sprays e refinamento.
- I03 — [PESQUISA_VEGETACAO.md](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/docs/props/PESQUISA_VEGETACAO.md): direção artística e biblioteca.
- I04 — [FLORES_VOLUMETRICAS.md](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/docs/props/FLORES_VOLUMETRICAS.md): representação floral e bake.
- I05 — [ROADMAP.md](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/ROADMAP.md): NAT-01–26 e critérios de aceite.
- I06 — [src/model/assets/tree.ts](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/src/model/assets/tree.ts), [shrub.ts](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/src/model/assets/shrub.ts), [vegetation-style.ts](https://github.com/raillen/flora-gen/blob/2fcea7f1cbf53293e6cfdb447b288a6c48014d84/src/model/assets/vegetation-style.ts): contratos atuais.
- I07 — [CI 46170796525](https://github.com/raillen/flora-gen/actions/runs/46170796525): testes aprovados, build falhou.
- I08 — [Polycraft main](https://github.com/raillen/polycraft/tree/4462af6dd8833477a2666338237ef4fe9604308b): design system e padrões de UX.

**Limitações:** não foi executado novo benchmark, nem implementada alteração no Flora Gen. As imagens esquemáticas são originais e não demonstram o estado atual da aplicação; galerias fotográficas são links externos. A resolução e os budgets devem ser validados em hardware real. O catálogo de expansão é uma proposta de pesquisa e exige identificação taxonômica e licenciamento por espécie antes da entrega. Este documento deve complementar, não substituir, os registros históricos do projeto.
