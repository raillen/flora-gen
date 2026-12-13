# Roadmap

## Entregue

- Separar o protótipo HTML em módulos TypeScript para estado, geração, renderização, controles e exportação.
- Empacotar bibliotecas, fontes, estilos e ícones localmente com Vite.
- Documentar a estrutura e as normas de implementação. Incluir no projeto as skills instaladas que se aplicam à manutenção.
- Acompanhar a compatibilidade dos quatro presets com regressões de geometria e receita.
- Organizar a edição em abas e reunir os modelos em um catálogo com seletor de categorias.
- Adicionar a aba Arquitetura com anexos, balanços, comércio, revestimentos por andar, aberturas, coberturas e acessos externos.

## Estabilização do Flora Gen

- [x] Corrigir a referência a `solid` no gerador de árvores V2, preservando os materiais facetados legados e acrescentando regressão específica.
- [x] Corrigir erros de TypeScript estrito (`shrub-v3.ts`, `boxwood-material.ts`, `shrub-v3-material.ts`, `flower-bake.test.ts`) e validar `npm test` (50/50) e `npm run build` (`tsc --noEmit` + Vite).
- [x] Reorganizar pastas (`src/core/`, `src/rendering/vegetation/`, `src/ui/vegetation/`), extrair núcleo compartilhado, eliminar dependências inversas de `generators/` para `rendering/` e validar fronteiras em `tests/core-architecture.test.ts`.
- [x] Desativar casas e edifícios como produto, abrir o laboratório de árvores na página inicial e manter `src/building/` apenas como referência técnica.
- [x] Renomear o produto para Flora Gen, com favicon SVG, cores de destaque e nomes de arquivos exportados próprios.
- [x] Acrescentar ferramentas de câmera e **Restaurar** aos laboratórios de árvores e arbustos.
- [x] Acrescentar grade, wireframe, modo noturno e sinalização de campos inválidos.
- [x] Alinhar o viewport e o workspace ao do Polycraft: céu com fog, environment map, iluminação de estúdio, grade compartilhada, HUD flutuante, toolbar de câmera, ações inferiores, inspetor lateral no desktop/tablet e gaveta vinda da direita no mobile.
- [x] Separar marca e métricas no topo esquerdo, trocar a navegação de categorias por dropdown e remover o menu de ângulos; focos de cacho/tronco e esqueleto permanecem na toolbar.
- [x] Exportar árvores e arbustos em GLB, OBJ, JSON (receita) e HTML com visualizador 3D autônomo.
- [x] FG-003: matriz de receitas legadas V1–V10/V1–V3, estilos e LODs com round-trip JSON; controles de estilo incompatíveis desativados no inspetor.
- [x] FG-008: cards de modelos com thumbnails 3D reais 16:9 (WebGL sob demanda via `IntersectionObserver` + cache em `localStorage`).
- [x] FG-004: baseline WebGL exercitado nas cinco espécies de referência (Carvalho `31.296 tris`, Ipê-amarelo `111.540 tris`, Buxinho V2 `30.136 tris`, Azaleia `10.504 tris`, Hortênsia `14.184 tris`) em vista ¾ com zero erros de console.
- [x] FG-009 e FG-010: controles exatos com Enter/Esc, mensagens de erro com `aria-describedby` + `aria-invalid`, sliders sincronizados com progresso visual e preservação do último modelo válido em entradas ou importações inválidas.
- [x] FG-011: regressões a 320 px sem overflow horizontal, HUD compacto, alvos de toque de 44 px, gaveta lateral e navegação móvel; Lighthouse de acessibilidade e boas práticas em 100.
- [x] Recuperar o viewport após perda de contexto WebGL e exibir o tempo de geração no status.
- [x] Validar árvores e arbustos em navegador real com WebGL, incluindo navegação, câmera, restauração e console sem erros.
- [x] Recriar o motor de texturas e materiais PBR (`pbr-engine.ts` + `material-overrides.ts`) com geração determinística e cache LRU de 5 canais (`Albedo`, `Normal`, `Roughness`, `AO`, `Height`) para casca, folhagem, flores e estilo Pintado à Mão, com suporte a upload de texturas próprias ao vivo (viewport e GLB) e exportação em lote `.zip`.
- [x] Alinhar fluxo de shaders, iluminação PMREM (`RoomEnvironment`), 4 cenários de estúdio, histórico Undo/Redo, travas por parâmetro, modal **Estúdio de Materiais**, modal **Arquivo e Exportação** e inspetor reorganizado em 4 abas (`Modelos`, `Geometria`, `Copa & Flora`, `Aparência`) à referência do PropCraft.
- [x] Refinar raízes de contraforte das árvores, preenchimento e casca PBR dos arbustos, renderização sob demanda (`requestRender`) e eliminação de vazamento de `aoMap` no descarte GPU.
- [x] Implementar as 14 árvores P0 e P1 do catálogo de vegetação: 4 coníferas (`Pinheiro`, `Abeto`, `Cipreste`, `Araucária` em `conifer-tree.ts`), 2 palmeiras (`Palmeira`, `Coqueiro` em `palm-tree.ts`) e 8 ornamentais floridas (`Jacarandá-mimoso`, `Flamboyant`, `Cerejeira`, `Quaresmeira`, `Manacá-da-serra` tricolor, `Magnólia`, `Paineira` barriguda e `Acácia`), com atlas PBR 5-canais dedicados, suporte aos 7 estilos artísticos, LOD 0–2 e filtros por família no catálogo (22 árvores no total).
- [x] Implementar as 12 árvores P2 monumentais, especiais e de pomar (catálogo expandido para 34 árvores): conífera gigante `Sequoia` (`conifer-tree.ts`), 5 especiais (`Baobá` barrigudo, `Figueira` com raízes aéreas descendentes, `Eucalipto` com casca descamante e folhas pendentes, `Jatobá` e `Bonsai` em vaso cerâmico esmaltado via `bonsai-tree.ts`) e 6 frutíferas (`Macieira`, `Laranjeira`, `Limoeiro`, `Mangueira`, `Jabuticabeira` cauliflora no tronco e `Pessegueiro` com frutos 3D paramétricos em `orchard-fruits.ts`), com novos padrões PBR 5-canais, filtros de 7 famílias no catálogo e regressões em `tests/trees-p2-orchard.test.ts`.
- [x] Consolidar o escopo exclusivo em **flora e natureza orgânica** (65 modelos em 6 categorias: `Árvores (34)`, `Arbustos (7)`, `Flores Botânicas (5)`, `Gramíneas (5)`, `Flora Silvestre (9)` e `Pedras e Rochas Naturais (5)`), com geradores puros em `src/generators/props/` (`flower-generator.ts`, `grass-generator.ts`, `wild-flora-generator.ts`, `rock-generator.ts`), motor PBR 5-canais em `src/rendering/props/prop-pbr.ts`, 7 estilos visuais, LOD 0–2, miniaturas 3D reais, exportação GLB/OBJ/JSON/HTML/ZIP e regressões em `tests/nature-props.test.ts`. Props artificiais/urbanos (vasos, cercas, muros, vias, pisos, postes, recipientes e mobiliário urbano) removidos do catálogo por decisão de produto.
- [x] Integrar a branch `feat/aquatic-plants` ao fluxo principal (`?props=aquatic`, elevando o catálogo orgânico para 72 modelos em 7 categorias): 7 espécies aquáticas (`Vitória-régia`, `Nenúfar`, `Lótus`, `Aguapé`, `Lentilha-d’água`, `Taboa`, `Pinheirinho-d’água`) com botânica V1/V2 e atlas originais em `src/assets/aquatic/`, composição de múltiplos exemplares com arraste e flutuação sincronizada, superfície de lagoa procedural com reflexos planares, cáusticas subaquáticas, correnteza, vista submersa, 6 shaders de composição, persistência de lagoa JSON e 4 suítes de testes (`aquatic.test.ts`, `aquatic-layout.test.ts`, `aquatic-water.test.ts`, `pond-optics.test.ts`). Referência em [AQUATICAS.md](docs/props/AQUATICAS.md).
- [x] Implementar e validar em WebGL os 7 props orgânicos P2 (catálogo expandido para 79 modelos em 8 categorias): categoria `Lavoura e Colheita (6)` (`?props=crops` em `crop-generator.ts`: `Plantações em Fileira`, `Hortaliças de Horta`, `Frutas de Colheita`, `Abóboras e Morangas`, `Canteiro Cultivado` e `Fardos de Feno`) e `Cristais e Drusas` em `Pedras e Cristais (6)` (`?props=rocks` em `rock-generator.ts`), com faces externas válidas (`FrontSide`), normais suavizadas, empacotamento sem colisões, rugosidade mineral fosca na matriz rochosa e regressões em `tests/nature-props.test.ts`.
- [x] Consolidar os 4 presets duplicados de Ipê (`Ipê-amarelo`, `Ipê-rosa`, `Ipê-roxo`, `Ipê-branco`) em um único modelo `Ipê` (catálogo enxugado para 31 árvores e 76 modelos em 8 categorias, preservando retrocompatibilidade de receitas JSON legadas), definir **Corolas 3D** (`flowerModel: 'corolla'`) como visualização inicial padrão para todas as árvores com flor e destacar o parâmetro **Cor das flores** em tempo real nos laboratórios de Árvores, Arbustos e Flores Botânicas, com suporte fiel em PBR e estilos estilizados/Cartoon.
- [x] Implementar morfologia floral 3D botânica distinta por espécie para todas as 9 árvores floridas em `src/generators/vegetation/ornamental-flowers.ts` (`Ipê` em trombeta, `Jacarandá` em sino tubular bilabiado arqueado, `Flamboyant` com 5 pétalas unguiculadas + estandarte pintado + estames, `Cerejeira` com 5 pétalas chanfradas em coração + coroa de estames, `Quaresmeira` e `Manacá` em estrela de 5 pétalas obovadas arredondadas com estames dimórficos falciformes, `Magnólia` em cálice duplo de tépalas com cone central, `Paineira` com 5 pétalas recurvadas + coluna estaminal e `Acácia` em pompons globosos plumosos), além de silhuetas 2D específicas por espécie nos atlas PBR 2×2 (`pbr-engine.ts`) e aprimoramento botânico das 5 `Flores Botânicas` (`flower-generator.ts`) + correção da rugosidade fosca PBR (`nature-prop-mesh.ts`, `prop-pbr.ts`), validado com regressões em `tests/trees-p0-p1.test.ts`, `tests/pbr-engine.test.ts`, `tests/nature-props.test.ts` e close-ups WebGL.
- [x] Diferenciar as 4 flores 3D das plantas aquáticas em `src/generators/vegetation/aquatic-asset.ts` (`Vitória-régia` em roseta ampla de múltiplos verticilos com cálice bordô, `Ninfeia` em estrela flutuante com 4 sépalas verdes planas, `Lótus` em taça de pétalas côncavas arredondadas com receptáculo de sementes e `Aguapé` em espiga de flores bilaterais voltadas para fora com tépala dorsal exibindo o olho azul-violeta e dourado), reconstruir flores de `Cacto Saguaro` e `Trepadeira` (+ pétalas arredondadas em `Vitória-Régia / Lótus`) em `wild-flora-generator.ts` e dotar as 9 árvores floridas de folhagem botânica autêntica por espécie em `pbr-engine.ts` + `botanical-textures-v4.ts` (frondes bipinadas em `Jacarandá`/`Flamboyant`/`Acácia`, folhas compostas palmadas em `Ipê`/`Paineira`, folhas de 3 nervuras em `Quaresmeira`/`Manacá`, serrilhadas em `Cerejeira` e obovadas brilhantes em `Magnólia`), validado com 132/132 testes (`aquatic.test.ts`, `pbr-engine.test.ts`, `nature-props.test.ts`) e inspeção WebGL em Chromium sem erros.
- [x] Diferenciar as 9 flores 3D nos estilos estilizados (`Cartoon Cozy`, `Low-Poly`, `Toon`, `Voxel`, `Retrô PS1`) em `cartoon-geometry.ts` e `cartoon-tree.ts`, aprimorar flores V1 de arbustos e calêndulas do `Canteiro Cultivado` (`crop-generator.ts`), atualizar caches de miniaturas (`tree:v5`, `prop:v4`) e corrigir `MaterialOverrideManager.applyToGroup` (`material-overrides.ts`) para preservar o baseline sem textura de materiais estilizados sólidos (eliminando vazamento de atlas cutout preto sobre copas e flores em `Cartoon Cozy`), validado com 134/134 testes (`tests/trees-p0-p1.test.ts`) e inspeção WebGL em Chromium sem erros.
- [x] Consolidar o foco exclusivo do roadmap em **plantas, verduras, legumes, frutas, flores e flora**: removida a categoria `Paisagens e Relevo` (`?props=landscapes`, `landscape-generator.ts` e slot `water`), retornando o estúdio a 76 modelos em 8 categorias e limpando todos os itens não botânicos (paisagens/relevo, mobiliário, arquitetura, veículos e infraestrutura) da lista de próximos modelos.
- [x] Implementar e validar em WebGL o Grupo 1 — **`Verduras e Legumes (7)`** (`?props=vegetables` em `src/generators/props/vegetable-generator.ts`, elevando o catálogo para **83 modelos em 9 categorias**): `Tomateiro`, `Milharal / Pé de Milho`, `Brócolis e Couve-flor`, `Berinjela e Pimentão`, `Alface, Couve e Repolho`, `Raízes e Bulbos` e `Vagem e Ervilha`, com geometria `FrontSide` pura determinística, cores sRGB→lineares calibradas, vento ao vivo, PBR 5-canais, LOD 0–2, miniaturas 3D reais e regressões em `tests/nature-props.test.ts` (135/135).
- [x] Implementar e validar em WebGL o Grupo 2 — **`Frutas e Frutíferas (6)`** (`?props=fruits` em `src/generators/props/fruit-generator.ts`, elevando o catálogo para **89 modelos em 10 categorias**): `Videira / Parreira`, `Bananeira`, `Morangueiro`, `Melancia e Melão`, `Abacaxizeiro` e `Frutíferas Tropicais` (coqueiro-anão, cajueiro com castanha, goiabeira e pitangueira), além de adicionar filtro interativo de categorias e destaque automático do capítulo visível no scroll em `docs/pesquisa/index.html`, validado com 136/136 testes (`tests/nature-props.test.ts`) e 2 rodadas WebGL em Chromium sem erros.
- [x] Refatorar modelagem 3D, calibração PBR e paletas rápidas de personalização nas **8 categorias fora de Árvores/Arbustos** (`Verduras e Legumes`, `Frutas e Frutíferas`, `Lavoura e Colheita`, `Flores Botânicas`, `Gramíneas`, `Flora Silvestre`, `Pedras e Cristais` e `Aquáticas`), extraindo primitivas botânicas fechadas e suaves em `src/core/geometry/botanical-primitives.ts`, removendo tufos artificiais de terra em modelos individuais (base limpa em `y = 0`), equilibrando cachos bilaterais/orçamento de triângulos na `Videira` e eliminando reflexo esbranquiçado de `clearcoat`, validado com 138/138 testes e 2 rodadas WebGL em Chromium sem erros.
- [x] Reconstruir integralmente a categoria **`Flora Silvestre`** (`wild-flora-{mushrooms,wood,botanicals,generator}.ts`, `nature-prop.ts`, `prop-pbr.ts`, `prop-lab.ts`) com **35 espécies/variedades personalizáveis** no seletor **Espécie / Variedade** no topo da aba `Modelos`: solver 3D fototrópico anti-colisão em 6 espécies de cogumelos + PBR `mushroom-cap`, 5 espécies de cactos, tampas de madeira herméticas com anéis/rachaduras/lascas quebradas + musgo conformado à curvatura em `fallen-log` (3) e `stump` (3), empacotamento circular sem sobreposição + PBR radial `lily-pad` em `water-lily` (3), 5 trepadeiras sinuosas entrelaçadas, 5 galhos caídos orgânicos (incluindo pinheiro com agulhas densas e pinhas 3D) e 5 tipos de folhas caídas 3D botânicas (bordo, carvalho + bolotas, bétula, tropicais, agulhas de pinheiro), validado com 141/141 testes (`tests/nature-props.test.ts`) e 2 rodadas de Gauntlet WebGL sem erros de console.
- [x] Elevar realismo PBR 5-canais (`prop-pbr.ts`, `nature-prop-mesh.ts`) e refinar modelagem/colisão 3D da **`Flora Silvestre`** em Gauntlet WebGL: normais Sobel 3×3 e albedos RGB multitom dedicados por espécie/slot (`wood-bark-{oak,birch,pine,driftwood}`, `wood-bamboo`, `wood-endgrain`, `moss-velvet`, `bracket-fungus`, `mushroom-{stipe,cap}`, `cactus-skin`, `lily-pad`, `dried-leaf`); detecção de colisões 3D ao longo de toda a curva Bézier dos caules e chapéus com adaptação morfológica da borda (`wild-flora-mushrooms.ts`), lamelas radiais 3D, base dextrógira sem artefato no ápice, silhuetas corrigidas em `morel` e `inkcap`; contraste em faixas nos fungos-orelha, lascas em fita e musgo aveludado em `wild-flora-wood.ts`; e acabamento botânico em `wild-flora-botanicals.ts` (Saguaro sem z-fighting basal, Barril com coroa compacta, pétalas obovadas cheias em `water-lily`, cortina densa pareada em `ivy` e acúmulo orgânico com sâmaras 3D em `leaf-litter`), validado com 141/141 testes e inspeção WebGL em Chromium sem erros.
- [x] Implementar e validar em WebGL o Grupo 3 — **`Ervas e Temperos (5)`** (`?props=herbs` em `src/generators/props/herb-generator.ts`, com **15 subtipos botânicos**): `Manjericão` (genovês, roxo opal e tailandês), `Alecrim` (toscano ereto, pendente e florido azul), `Hortelã` (comum, pimenta e chocolate), `Salsinha e Coentro` (lisa italiana, crespa e coentro com umbelas brancas) e `Lavanda` (inglesa, francesa com brácteas apicais e branca), com base limpa em `y = 0`, cores sRGB→lineares calibradas, PBR 5-canais (`wood-bark-oak`, `botanical-leaf`, `petal-velvet`), vento ao vivo, LOD 0–2 e regressões em `tests/nature-props.test.ts` (142/142).
- [x] Remover completamente a categoria **`Pedras e Cristais (6)`** (`?props=rocks`, `src/generators/props/rock-generator.ts` e perfis PBR minerais) mantendo o Flora Gen estritamente focado em **plantas, verduras, legumes, frutas, ervas, flores e flora** (**88 modelos em 10 categorias**, com `PropMeshSlot` centralizado em `src/model/assets/nature-prop.ts` e validação estrita rejeitando `'rocks'`).
- [x] Concluir **Etapa 1 do Gauntlet Loop Visual — `Flores Botânicas (5)`** (`?props=flowers` em `src/generators/props/flower-generator.ts`, `nature-prop.ts`, `prop-pbr.ts`, `nature-prop-mesh.ts`, `prop-lab.ts`): reconstrução anatômica completa de `Girassol`, `Margarida`, `Tulipa`, `Rosa` e `Lírio` com **15 cultivares botânicos (`subType`)**, 4 slots PBR dedicados (`herbaceous-stem`, `floral-disc`, `botanical-leaf`, `petal-velvet` com nervuras radiantes e rugosidade fosca), base limpa em `y = 0`, regressões em `tests/nature-props.test.ts` (142/142) e evolução WebGL verificada em Chromium (Baseline `4.2/10` → Rodada 1 `7.1/10` → Rodada 2 `9.5/10`, zero erros de console).
- [x] Concluir **Etapa 2 do Gauntlet Loop Visual — `Gramíneas (5)`** (`?props=grasses` em `src/generators/props/grass-generator.ts`, `nature-prop.ts`, `prop-pbr.ts`, `nature-prop-mesh.ts`, `prop-lab.ts`): reconstrução botânica completa de `Grama de Jardim`, `Capim-Alto`, `Tufo Seco`, `Capim-dos-Pampas` e `Junco / Taboa` com **15 espécies/variedades (`subType`)**, bainhas basais foliares sobrepostas em `y = 0` (sem discos de solo nem colares cilíndricos), lâminas com nervuras paralelas em quilha V, colmos articulados, plumas sedosas, espigas aveludadas, algodão em dispersão, guarda-chuvas de papiro e trevos/margaridinhas, 4 perfis PBR graminoides dedicados (`grass-blade`, `grass-culm`, `grass-plume`, `cattail-velvet`), regressões em `tests/nature-props.test.ts` (143/143) e evolução WebGL verificada em Chromium (Baseline `4.4/10` → Rodada 1 `7.4/10` → Rodada 2 `9.5/10`, zero erros de console).
- [ ] Aprovar a publicação pelo workflow de Pages.

## Plano mestre de evolução procedural

O [relatório mestre](docs/pesquisa/relatorio.md) e sua [versão HTML](docs/pesquisa/relatorio.html) consolidam 92 melhorias `FG-*`, arquitetura botânica, UI, materiais, LOD, exportação e benchmarks. Ele é pesquisa e direção; o status real permanece neste roadmap.

Próximos bounded checks, em ordem:

- **P0 — FG-013**: aprovação artística dos sete estilos por categoria.
- **P1 — FG-014/FG-015/FG-016/FG-017**: schema/migrações, sub-seeds, `PlantGraph` e adapters dos geradores legados.
- **P1 — FG-039/FG-056**: paletas sem rebuild estrutural e instrumentação p50/p95 por estágio.
- **P1 — FG-066**: GLB passa no validador, reimporta no Three.js/Blender e preserva materiais, texturas, bounds e pivô.

Decisão atual de interface: o menu de ângulos foi removido por solicitação de produto, embora o relatório ainda liste vistas no HUD. A navegação de vegetação usa dropdown; o inspetor mobile é gaveta lateral direita.

## Módulos realocados (Delete-Zone)

Não recriar arquivos de vegetação na raiz de `src/rendering/` ou `src/ui/`, nem importar `rendering/` dentro de `src/generators/`.

| Caminho antigo | Motivo da remoção | Substituto atual |
| --- | --- | --- |
| `src/rendering/{bark-v7,botanical-textures,botanical-textures-v4,boxwood-material,flower-bake-v6,flower-textures-v5,shrub-v3-material,tree-viewport,vegetation-style-material}.ts` | Misturava renderização de edifícios e de vegetação no mesmo diretório | `src/rendering/vegetation/*` |
| `src/ui/{tree-lab,shrub-lab,nature-inspector,vegetation-style-controls}.ts` e `src/ui/tree-lab.css` | Misturava inspetor de edifícios com laboratórios do Nature Studio e duplicava utilitários | `src/ui/vegetation/*` (e `lab-shared.ts` / `nature-lab.css`) |
| Vetores, curvas Bézier e ruído duplicados em cada gerador/textura | Copy-paste em mais de dez arquivos com risco de divergência | `src/core/geometry/{vector,curve,mesh}.ts` e `src/core/noise.ts` |

## Próximos pontos de manutenção

- Disponibilizar Objetos de cena no catálogo quando o gerador dessa categoria estiver implementado.
- Expandir as verificações de interação em navegadores e telas de toque.
- Medir a frequência e o custo da reconstrução da cena durante o arraste de controles para identificar ajustes de desempenho.

As mudanças entregues estão no [changelog](CHANGELOG.md).

## Expansão procedural — Foco exclusivo em Plantas, Verduras, Legumes e Frutas

**Decisão de escopo**: o Flora Gen foca exclusivamente em **plantas, flores, verduras, legumes, frutas, ervas, árvores, arbustos, aquáticas, fungos/flora silvestre e composições botânicas**. Pedras, rochas, cristais, paisagens/relevo (terrenos, montanhas, cavernas, rios, lagos, praias, ilhas, cachoeiras, penhascos), mobiliário, edifícios, ruínas, infraestrutura, veículos e objetos urbanos foram excluídos do produto e da fila de criação.

### Fundação mínima (pré-requisito)

- [x] Contrato de asset, PRNG determinístico e receitas versionadas para árvores, arbustos, aquáticas e flora/lavoura, validados por testes e importação.
- [ ] Conectores e superfícies de suporte para compor conjuntos botânicos (jardins, hortas, pomares e florestas) em cena.
- [ ] Baseline visual, testes de geometria, LOD, desempenho e exportação.

### P0 — Flora essencial (concluído)

- [x] Árvores frondosas (geradores V8–V10 com fusão lenhosa, copa em lobos, 9 ornamentais floridas com `Ipê` unificado e cor floral personalizável, 6 frutíferas, 5 especiais e 7 estilos)
- [x] Coníferas (`Pinheiro`, `Abeto`, `Cipreste`, `Araucária` e `Sequoia`, com `conifer-tree.ts`, atlas PBR de agulhas/escamas, 7 estilos e LOD 0–2)
- [x] Arbustos (geradores V1–V3, 7 presets botânicos incluindo `Cerca viva`, 7 estilos e LOD 0–2)
- [x] Flores (`?props=flowers` — `Margarida`, `Tulipa`, `Girassol`, `Rosa`, `Lírio` em `flower-generator.ts`)
- [x] Gramíneas (`?props=grasses` — `Grama de Jardim`, `Capim-Alto`, `Tufo Seco`, `Capim-dos-Pampas`, `Junco / Taboa` em `grass-generator.ts`)
- [x] Cercas vivas (cobertas pelo preset botânico `Cerca viva` em `?props=shrubs`)

### P1 — Flora complementar e aquática (10/10 concluídos)

- [x] Cogumelos (`?props=wild-flora` — `Cogumelos` em `wild-flora-generator.ts`)
- [x] Samambaias (`?props=wild-flora` — `Samambaia` em `wild-flora-generator.ts`)
- [x] Cactos (`?props=wild-flora` — `Cacto Saguaro` em `wild-flora-generator.ts`)
- [x] Palmeiras (`Palmeira` e `Coqueiro` em `palm-tree.ts`, estipe anelado, palmito/cocos 3D, frondes pinadas PBR, 7 estilos e LOD 0–2)
- [x] Trepadeiras (`?props=wild-flora` — `Trepadeira` em `wild-flora-generator.ts`)
- [x] Troncos caídos (`?props=wild-flora` — `Tronco Caído` em `wild-flora-generator.ts`)
- [x] Tocos (`?props=wild-flora` — `Toco com Raízes` em `wild-flora-generator.ts`)
- [x] Galhos (`?props=wild-flora` — `Galho Caído` em `wild-flora-generator.ts`)
- [x] Folhas caídas (`?props=wild-flora` — `Folhas Caídas` em `wild-flora-generator.ts`)
- [x] Plantas aquáticas (`?props=aquatic` — laboratório dedicado com 7 espécies V1/V2, lagoa animada com reflexos/cáusticas/correnteza e compositor multi-exemplares em `aquatic-asset.ts` e `aquatic-lab.ts`, além de `Vitória-Régia / Lótus` em `?props=wild-flora`)

### P2 — Lavoura, horta e pomar já entregues (7/7 concluídos)

- [x] Plantações (`?props=crops` — `Plantações em Fileira` em `crop-generator.ts`)
- [x] Hortaliças (`?props=crops` — `Hortaliças de Horta` em `crop-generator.ts`)
- [x] Frutas (`?props=crops` — `Frutas de Colheita` em `crop-generator.ts`)
- [x] Árvores frutíferas (`Macieira`, `Laranjeira`, `Limoeiro`, `Mangueira`, `Jabuticabeira` cauliflora e `Pessegueiro`, com frutos 3D paramétricos em `orchard-fruits.ts`, 7 estilos, PBR 5-canais e LOD 0–2; especificação de ciclos futuros em [POMARES.md](docs/props/POMARES.md))
- [x] Abóboras (`?props=crops` — `Abóboras e Morangas` em `crop-generator.ts`)
- [x] Canteiros (`?props=crops` — `Canteiro Cultivado` em `crop-generator.ts`)
- [x] Fardos de feno (`?props=crops` — `Fardos de Feno` em `crop-generator.ts`)

### Próximos modelos para criar — Plantas, Verduras, Legumes e Frutas

- **Verduras, legumes e raízes (modelos dedicados — 7/7 concluídos em `?props=vegetables`, `vegetable-generator.ts`)**
  - [x] Tomateiro (`tomato-plant` — pé tutorado com estaca de madeira, amarrações, folhas compostas pinadas, cachos de tomates com cálice estrelado e flores amarelas)
  - [x] Milharal / Pé de milho (`corn-stalk` — colmos articulados com raízes-escora, folhas arqueadas, espigas com grãos em relevo, palha aberta, seda e pendão)
  - [x] Brócolis e Couve-flor (`broccoli-cauliflower` — floretes volumétricos em filotaxia de Fibonacci, talos carnosos e folhas basais onduladas)
  - [x] Berinjela e Pimentão (`eggplant-pepper` — arbustos frutíferos com berinjelas pendentes + cálice 5-lobado + flores violetas e pimentões tetralobados vermelhos/amarelos/verdes)
  - [x] Alface, Couve e Repolho (`leafy-greens` — trio com roseta de alface crespa, cabeça compacta de repolho roxo e couve-manteiga ereta)
  - [x] Cenoura, Beterraba, Rabanete, Batata, Cebola e Alho (`root-vegetables` — conjunto de colheita com 3 cenouras, beterraba de talos rubis, 3 rabanetes, 2 batatas, cebola dourada com brotos e bulbo de alho de 8 dentes)
  - [x] Vagem / Feijão-de-corda e Ervilha (`bean-trellis` — treliça A-frame de bambu ancorada em canteiro elevado, ramos espiralados, folhas trifolioladas, flores e vagens curvas com caroços em relevo)
- **Frutas e frutíferas (plantas e frutos detalhados — 6/6 concluídos em `?props=fruits`, `fruit-generator.ts`)**
  - [x] Videira / Parreira (`grapevine` — parreira lenhosa em latada T de madeira, folhas palmadas de 5 lobos, gavinhas em espiral e cachos cônicos densos de uvas roxas e verdes)
  - [x] Bananeira (`banana-plant` — pseudocaule fibroso com broto lateral, folhas tropicais rasgadas pelo vento, cacho arqueado em pencas de bananas e coração bordô pendente)
  - [x] Morangueiro (`strawberry-plant` — touceira de folhas trifolioladas serrilhadas, estolões com mudas, flores brancas de 5 pétalas e morangos pendentes com cálice estrelado)
  - [x] Melancia e Melão (`melon-vine` — ramas rasteiras com folhas lobadas, gavinhas, flores amarelas, melancia rajada, melão cantaloupe rendilhado e melão amarelo)
  - [x] Abacaxizeiro (`pineapple-plant` — roseta rígida de folhas em espada verde-azuladas, sincarpo dourado com escamas em losango cruzado e coroa foliar ereta)
  - [x] Cajueiro, Goiabeira, Pitangueira e Coqueiro-anão (`tropical-orchard` — quarteto tropical com coqueiro-anão de frondes pinadas e cocos, cajueiro com cajus e castanhas curvas, goiabeira e pitangueira com frutos costelados de 8 gomos)
- **Ervas aromáticas, temperos e medicinais (5/5 concluídos em `?props=herbs`, `herb-generator.ts` — 15 subtipos botânicos)**
  - [x] Manjericão (`basil` — `sweet-genovese`, `purple-basil`, `thai-basil` com folhas opostas decussadas côncavas e espigas florais terminais)
  - [x] Alecrim (`rosemary` — `upright-tuscan`, `prostrate-trailing`, `flowering-blue` com ramos lenhosos PBR, agulhas verde-oliva/prateadas e flores azuis)
  - [x] Hortelã (`mint` — `spearmint`, `peppermint-dark`, `chocolate-mint` com folhas serrilhadas, caules quadrados e estolões rasteiros)
  - [x] Salsinha e Coentro (`parsley-coriander` — `flat-leaf-parsley`, `curly-parsley` e `coriander-cilantro` com umbelas compostas de flores brancas)
  - [x] Lavanda (`lavender` — `english-lavender`, `french-topped` com brácteas apicais magenta e `white-lavender` sobre moita verde-prateada)
- **Grupo 4 — Flores, folhagens ornamentais e suculentas (próximos modelos)**
  - [ ] Orquídea (*Phalaenopsis*, *Cattleya*, *Dendrobium*)
  - [ ] Hibisco (*Hibiscus rosa-sinensis*, dobrado e tropical)
  - [ ] Bromélia (*Guzmania*, *Aechmea*, *Neoregelia*)
  - [ ] Helicônia e Ave-do-paraíso (*Strelitzia reginae*)
  - [ ] Costela-de-adão (*Monstera deliciosa* e *Adansonii*)
  - [ ] Espada-de-são-jorge (*Dracaena trifasciata* verde e variegação dourada)
  - [ ] Babosa (*Aloe vera*) e Agave ornamental
  - [ ] Suculentas em roseta (*Echeveria*, *Sedum*, *Sempervivum*)
  - [ ] Bambu ornamental em touceira (*Bambusa*, *Phyllostachys* verde, dourado e negro)
- **Grupo 5 — Verduras, legumes e hortaliças complementares (próximos modelos)**
  - [ ] Pepino e Abobrinha (rama rasteira e tutor vertical com flores amarelas e frutos)
  - [ ] Quiabo e Jiló (hastes eretas com flores creme de centro vinho e frutos)
  - [ ] Mandioca e Batata-doce (folhagem palmada/rasteira e raízes tuberosas de colheita)
  - [ ] Espinafre, Rúcula e Agrião (tufos folhosos delicados de horta)
  - [ ] Alho-poró e Cebolinha (feixes tubulares e hastes folhosas com base branca)
  - [ ] Alcachofra e Aspargo (roseta escultural com capítulos escamosos e turíons eretos)
- **Grupo 6 — Ervas medicinais, chás e especiarias (próximos modelos)**
  - [ ] Camomila e Calêndula medicinal (ramagem delicada com capítulos florais)
  - [ ] Erva-cidreira / Melissa e Capim-limão (touceiras aromáticas folhosas)
  - [ ] Tomilho, Orégano e Manjerona (subarbustos rasteiros e aromáticos de folhas miúdas)
  - [ ] Sálvia e Louro (folhagem aveludada verde-prateada e ramos aromáticos brilhantes)
  - [ ] Gengibre e Cúrcuma / Açafrão-da-terra (hastes folhosas tropicais, inflorescência e rizomas)
- **Grupo 7 — Frutas pequenas, trepadeiras frutíferas e exóticas (próximos modelos)**
  - [ ] Maracujazeiro em parreira (folhas trilobadas, gavinhas, flor-da-paixão 3D e frutos)
  - [ ] Amoreira, Framboeseira e Mirtilo (arbustos frutíferos com bagas em cachos)
  - [ ] Mamoeiro (tronco anelado com coroa de folhas palmadas e frutos no caule)
  - [ ] Pitaya em tutor (ramos triangulares suculentos, flor noturna e frutos escamosos)
  - [ ] Romãzeira, Abacateiro e Caquizeiro (frutíferas detalhadas de pomar)
- **Grupo 8 — Composições exclusivamente botânicas (próximos modelos)**
  - [ ] Jardins floridos compostos (bordaduras e maciços multiespécies)
  - [ ] Hortas e canteiros compostos (consórcios de verduras, legumes e ervas)
  - [ ] Pomares compostos (grupos harmônicos de frutíferas e sub-bosque)
  - [ ] Florestas e bosques multi-espécies (árvores, arbustos, samambaias, fungos e serapilheira)

### Fila de Gauntlet Loop Visual (Categoria por Categoria)

Refatoração sistemática de modelagem 3D, variedades botânicas (`subType`) e texturas PBR 5-canais com avaliação honesta em navegador WebGL até atingir o padrão das Árvores/Arbustos e da Flora Silvestre:

- [x] `Flora Silvestre (9)` — concluída (35 subtipos botânicos, solver anti-colisão 3D e PBR Sobel por espécie)
- [x] `Ervas e Temperos (5)` — concluída (15 subtipos botânicos, base limpa `y = 0` e calibração linear RGB)
- [x] **Etapa 1 — `Flores Botânicas (5)` (`?props=flowers`)**: concluída em Gauntlet WebGL (`4.2/10` → `7.1/10` → `9.5/10`) — reconstrução anatômica completa de `Girassol`, `Margarida`, `Tulipa`, `Rosa` e `Lírio` + 15 cultivares (`subType`) + perfis PBR florais dedicados (`herbaceous-stem`, `floral-disc`, `petal-velvet`)
- [x] **Etapa 2 — `Gramíneas (5)` (`?props=grasses`)**: concluída em Gauntlet WebGL (`4.4/10` → `7.4/10` → `9.5/10`) — reconstrução botânica completa de `Grama de Jardim`, `Capim-Alto`, `Tufo Seco`, `Capim-dos-Pampas` e `Junco / Taboa` + 15 espécies (`subType`) + 4 perfis PBR graminoides dedicados (`grass-blade`, `grass-culm`, `grass-plume`, `cattail-velvet`)
- [ ] **Etapa 3 — `Verduras e Legumes (7)` (`?props=vegetables`)**: upgrade anatômico, subtipos hortícolas e PBR foliar/frutífero
- [ ] **Etapa 4 — `Frutas e Frutíferas (6)` (`?props=fruits`)**: upgrade anatômico, subtipos frutíferos e PBR
- [ ] **Etapa 5 — `Lavoura e Colheita (6)` (`?props=crops`)**: upgrade geométrico, composição natural e PBR
- [ ] **Etapa 6 — `Aquáticas (7)` (`?props=aquatic`)**: revisão visual de folhagem, floração e materiais sobre a lagoa

Marque um item concluído somente após implementação, revisão visual em WebGL, testes e validação dos formatos de exportação.

### Refinamento de vegetação antes da expansão (V5–V10 experimental)

A V4 mostrou placas florais repetitivas; V5 introduziu corolas individuais e V6 introduziu bake de cachos. As três continuam experimentais. Referências: [pesquisa consolidada](docs/props/PESQUISA_VEGETACAO.md) e [experimentos de flores volumétricas](docs/props/FLORES_VOLUMETRICAS.md).

- [ ] P0: executar build e testes completos da branch; fixar baseline WebGL real e capturas V4 (carvalho e ipê-amarelo).
- [ ] P0: validar casca, raízes contínuas, perfil lenhoso e UVs do protótipo V7 (núcleo isolado verificado); melhorar raízes alongadas, fundir bifurcações e avaliar texturas originais e CC0/PBR com iluminação real.
- [ ] P0: comparar cards individuais e corola tubular 3D, com cachos seedados de profundidade e orientação independentes (protótipo V5 implementado, geometria e prévia Canvas verificadas isoladamente; WebGL e aprovação artística pendentes).
- [ ] P0: revisar atlas e materiais florais, normal editing, translucidez, espaços negativos, variedade de estágios e parâmetros; aprovar um ipê de referência.
- [ ] P1: validar bake de cachos próprios e clouds (protótipo V6 implementado e núcleo verificado isoladamente), medir LODs/overdraw e implementar vento GPU ancorado; implementar GLB estático e validar reimportação.
- [ ] P1: generalizar somente após aprovação para demais ipês, jacarandá, flamboyant, cerejeira e outros perfis do catálogo de pesquisa.
- [ ] P2: impostores multivista, florestas e pomar futuro (escopo separado, sem frutificação nesta etapa).

- [ ] Validar V8 (núcleo isolado verificado): superfície implícita, transições para ramos finos, UVs e orçamento de resolução. V9: envelope e espaçamento de cachos, coerência entre LODs. V10: casca fibrosa, mapas e shader de transmissão aproximada em WebGL. Não marcar como concluído antes de build, render e exportação verificados.

### Flora Gen: direção de produto

- [ ] Validar inspetor com abas e catálogo em desktop/mobile/teclado nos laboratórios de árvores e arbustos.
- [ ] Validar os seis presets de arbusto independentes e os sete estilos (núcleo verificado isoladamente; WebGL e revisão artística pendentes).
- [ ] Refinar árvores cartoon (carvalho, salgueiro, bordo, bétula e ipês) com silhuetas e folhas esculpidas; revisar florada e proporções.
- [ ] GLB com cores de vértice e materiais; teste real WebGL e aprovação artística antes de expansão.

- [ ] Validar os sete estilos por categoria, seus parâmetros próprios e edição automática (prévia Canvas, build e WebGL verificados); medir latência dos geradores pesados e transições de câmera. Verificar importação/exportação e aparência antes de aprovar.

### Consolidação do Flora Gen

Estado em 28/11/2026: sete estilos por categoria e edição automática presentes no código. Nenhum dos estilos tem aprovação artística final; testes, build e WebGL verificados. Consulte [limitações por estilo](docs/props/CARTOON_E_ARBUSTOS.md#limitações-atuais-28112026) e [evidências](docs/props/ENTREGA_ARVORES.md). Esta fila técnica complementa, sem substituir, as prioridades P0–P4 das 138 famílias. Aqui P0 = bloqueador de qualidade/validação, P1 = alta prioridade após baseline, P2 = expansão.

#### P0 · validação, interface e qualidade visual

| ID | Pendência | Critério de aceite proposto |
|---|---|---|
| NAT-01 | Build e regressões do repositório; ambiente WebGL e prévia do build real | `npm ci`, `npm test`, `npm run build` bem-sucedidos; abrir rotas reais sem erros, V1–V10 e sete estilos por categoria; preservar receitas e arquitetura. |
| NAT-02 | Edição automática e controles por estilo | Cada parâmetro visível tem efeito mensurável/visual; nenhuma opção incompatível; verificar valores inválidos, mudanças rápidas, câmera, troca de modelo/estilo/versão e importação. |
| NAT-03 | Baseline artístico reproduzível | Aprovar carvalho, ipê-amarelo e arbusto florido em cada estilo; vistas frente, lateral, topo e detalhe, luz fixa, seed registrada. Capturas Three.js, não só Canvas. |
| NAT-04 | Madeira e arquitetura Stylized | Raízes naturais, junções suaves, espessuras hierárquicas, UVs coerentes, casca menos repetitiva e silhueta específica por espécie. Sem ilhas ou faces inválidas. |
| NAT-05 | Folhas, flores e copas Stylized | Atlas com volume, variação e alpha coerente; cachos sem placas evidentes; estágios distintos; teste de iluminação traseira, LODs e cobertura sem colisões grosseiras. |
| NAT-06 | Cartoon Cozy | Copas esculpidas coesas, troncos e raízes com proporções próprias, folhas e pétalas reconhecíveis por espécie, orçamento geométrico menor sem perder leitura. |
| NAT-07 | Low Poly Faceted | Geometria deliberadamente simplificada, normais por face, flores econômicas e paleta consistente, inclusive ipês. |
| NAT-08 | Hand Painted | Atlas e materiais originais com pinceladas direcionais e variação de pigmentação; textura distinta de casca, folhas e pétalas; leitura próxima e distante. |
| NAT-09 | Toon Fantasy | Silhuetas próprias, faixas de luz e sombras previsíveis, opções de contorno quando úteis; validar iluminação e parâmetros no shader real. |
| NAT-10 | Voxel | Ocupação sem lacunas indevidas, resolução controlada, faces internas removidas e mesclagem de faces externas; movimento que preserve blocos. |
| NAT-11 | Retro PS1 | Modelos e flores econômicos, atlas pixelados, paleta e precisão configuráveis; efeitos retrô opcionais sem chamar de emulação completa. |
| NAT-12 | Arbustos independentes | Seis presets com silhueta, folhas e flores específicas; dimensões e base coerentes; cerca viva modular tratada separadamente; compatibilidade de receitas legadas. |

#### P1 · consolidação técnica e produto

| ID | Pendência | Critério de aceite proposto |
|---|---|---|
| NAT-13 | Desempenho durante edição | Medir tempo p50/p95 de geração e resposta, FPS e memória em dispositivo de referência. Avaliar workers, cancelamento de geração obsoleta, prévia leve durante arraste e cache de materiais/geometria. |
| NAT-14 | LOD, instancing e overdraw | Definir orçamentos por estilo e prop; reduzir malhas, chamadas e transparência; transições com silhueta/âncoras estáveis. Testar uma árvore e uma cena densa. |
| NAT-15 | Vento hierárquico e materiais vegetais | Vento GPU com ancoragem em tronco, galhos, folhas e flores; verificar repouso, amplitude, direção e LOD. Transmissão/normal map validados sob luz real; avaliar depth/paralaxe opcional. |
| NAT-16 | Exportação GLB/glTF e interoperabilidade | Reimportar em Three.js e Blender; escala, pivô, geometria, cores, alpha, UV e materiais preservados quando suportados. Documentar fallback de shaders/vento; OBJ/JSON continuam disponíveis. |
| NAT-17 | UX integrada e persistência | Catálogo de vegetação com miniaturas renderizadas, parâmetros filtrados, presets próprios, estados de geração e erro, restaurar/undo/redo, teclado e toque. Uma prévia derivada do mesmo build. |
| NAT-18 | Fundação modular comum | Contrato de asset, conectores, limites, superfícies de suporte, seed e versão; reuso sem quebrar receitas existentes. Validar integração com arquitetura e futuros props. |
| NAT-19 | Testes de qualidade contínuos | Matriz de espécies, estilos, estágios, LODs, seeds e importação; regressões visuais e geométricas; medir desempenho e registrar aprovação sem atualizar baselines indiscriminadamente. |

#### P2 · expansão após consolidação

| ID | Pendência | Próxima entrega |
|---|---|---|
| NAT-20 | Coníferas, pedras, flores e gramíneas | Geradores independentes na fila artística original; compartilhar motores e estilos; aprovar referência visual antes de multiplicar presets. |
| NAT-21 | Cercas vivas, vasos e jardineiras | Módulos conectáveis e encaixe de plantas; não confundir preset de arbusto com gerador de cerca viva contínua. |
| NAT-22 | Demais props essenciais e utilitários | Retomar as primeiras 25 famílias do catálogo, incluindo cercas, muros, caixas, barris, postes e bancos. |
| NAT-23 | Vegetação complementar | Cogumelos, samambaias, cactos, palmeiras, trepadeiras, troncos, tocos e demais famílias da fila P1. |
| NAT-24 | Novas espécies ornamentais | Jacarandá, flamboyant, cerejeira e demais perfis da pesquisa, após aprovação dos ipês. |
| NAT-25 | Pomar (adiado por decisão de escopo) | Módulo separado com estágios de crescimento, botão, flor, fruto verde/maduro e colheita; não implementar agora. |
| NAT-26 | Composição de ambientes | Após biblioteca e exportação estáveis, espalhamento, biomas, jardins e florestas, depois demais famílias P2–P4. |

**Ordem recomendada:** NAT-01 a NAT-03 primeiro; depois refinar os sete estilos e arbustos em pequenos lotes, sem criar nova versão apenas para acumular recursos. NAT-13 a NAT-19 podem avançar quando necessários para atingir os critérios P0. Os IDs não representam prazos nem funcionalidades entregues. Todas as linhas continuam abertas; a priorização é proposta técnica.

#### Pesquisa de arbustos V2 (detalhamento de NAT-12)

A revisão do código confirmou que todos os estilos partem de volumes opacos de copa e que Stylized denso é adaptado ao material Cartoon. Priorizar [SHR-01 a SHR-08](docs/props/PESQUISA_ARBUSTOS.md#plano-de-implementação-e-aceitação): esqueleto multicaules, folhas reais/sprays, perfis de azaleia e hortênsia, representações e materiais específicos por estilo, LOD e vento. O buxinho Stylized deve ser aprovado sem massas opacas de copa. Preservar V1, não introduzir pomar. Nenhum item novo implementado. Consulte a [biblioteca HTML](docs/pesquisa/index.html).

**Arbustos V2:** SHR-01 a SHR-04 parcialmente implementados no Buxinho Stylized: contrato versionado, grafo, folhas e mapas PBR. Prévia Canvas validada isoladamente, sem build real. Custo acima dos alvos e copa ainda aberta; priorizar distribuição de base, atlas de sprays e LOD por grupos antes de outras espécies/estilos. SHR-05 a SHR-08 continuam abertos.

**Atualização V3:** seis perfis e sete estilos implementados experimentalmente. SHR-04 avançou com bake de folhas, galhos e flores nos LODs híbridos (126 combinações exercitadas no núcleo isolado). Priorizar WebGL real e qualidade de silhueta, reduzir LOD0 e LOD1 florido, cache/worker de atlas, exportação de materiais e transição de LOD. Todos os critérios SHR continuam abertos até aceite. Veja [evidências](docs/props/PESQUISA_ARBUSTOS.md#arbustos-v3-seis-perfis-sete-estilos-e-folhagem-híbrida).

**Refinamento V3:** perfil orgânico adaptativo, preenchimento basal, brotos de lacuna, pecíolos e sépalas da hortênsia. Todos os seis LOD0 Stylized reduziram triângulos na comparação isolada, mas permanecem acima do alvo. Próxima prioridade: validar o aplicativo real, corrigir silhueta e reduzir o custo LOD0 por importância visual. SHR-01 a SHR-08 continuam parcialmente implementados; aceite artístico e desempenho abertos. [Comparação](docs/pesquisa/arbustos-closeup.html).
