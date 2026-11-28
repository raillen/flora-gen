# Arbustos V2: pesquisa e especificação de implementação

**Estado: proposta, 28/11/2026.** Nenhum novo gerador implementado nesta atualização. A prioridade é substituir massas opacas por arquitetura vegetal explícita nos estilos que exigem folhas e galhos reconhecíveis. Preservar V1, árvores V1–V10, receitas e sete estilos.

## Diagnóstico do código atual

- [shrub.ts](../../src/generators/vegetation/shrub.ts): cada haste termina num crownVolume opaco; surfaceLeaves cobre a superfície, não os nós dos ramos. A densidade altera parcialmente os volumes, mas não um esqueleto multicaules ramificado. Flores são posicionadas na superfície da massa.
- [shrub-asset.ts](../../src/generators/vegetation/shrub-asset.ts): stylized é encaminhado ao material cartoon. O adaptador utiliza cores de vértice sem atlas botânico específico.
- [vegetation-style.ts](../../src/model/assets/vegetation-style.ts): Low Poly e Voxel removem folhas superficiais; Retro reduz cobertura. As demais diferenças são majoritariamente resolução e material. [style-geometry.ts](../../src/generators/vegetation/style-geometry.ts) voxeliza amostras da casca poligonal, não o volume.
- [shrub.ts (contrato)](../../src/model/assets/shrub.ts): V1 tem seis presets, dimensões, hastes, densidade, tamanho/cor de folha e flor, estágio. Não tem níveis de galhos, entrenós, filotaxia, perfis de folha, poda real nem organização de inflorescência.
- Conclusão: separar grafo botânico, representação geométrica e material. Um volume de crescimento pode ser invisível; não renderizá-lo no Stylized denso. Não confundir folhas geométricas com polígonos verdes sem anatomia.

## Fontes e técnicas

| Técnica | Aplicação proposta | Fonte |
|---|---|---|
| Space Colonization | Pontos de atração dentro de envelope; crescimento de vários caules, competição e poda | [Runions, Lane e Prusinkiewicz, 2007](https://doi.org/10.2312/NPH/NPH07/063-070) |
| Ramificação por regras e crescimento | Controle de nós, entrenós, dominância apical, níveis e raio | [Algorithmic Botany](https://algorithmicbotany.org/papers/) |
| Folhas geométricas e frondes | Malhas curvas fixadas ao eixo, orientação e recorte de folhas | [SpeedTree: meshes](https://docs.unity.com/en-us/speedtree-modeler/10/meshes), [leaf properties](https://docs.unity.com/en-us/speedtree-modeler/10/leaf-mesh-generator-properties), [fronds](https://docs.unity.com/en-us/speedtree-modeler/10/frond-generator) |
| Poda de colisão e sombra | Remover sobreposições excessivas e folhas internas invisíveis, não eliminar toda folhagem interior | [SpeedTree: procedural techniques](https://docs.unity.com/en-us/speedtree-modeler/10/procedural-techniques) |
| Cards e billboard clouds | Bakes por ramo ou cacho, normais e alpha; substituir grupos distantes mantendo volume | [Décoret et al., 2003](https://graphics.cs.yale.edu/publications/billboard-clouds-extreme-model-simplification), [Franzke et al.](https://graphics.uni-konstanz.de/publikationen/Franzke2005RealtimeRendering/index.html) |
| Normais e luz transmitida | Folhagem de dupla face, normal map, máscara de transmissão de nervuras | [GPU Gems 3, SpeedTree](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-4-next-generation-speedtree-rendering), [Unreal Two Sided Foliage](https://dev.epicgames.com/documentation/en-us/unreal-engine/shading-models-in-unreal-engine) |
| Alpha cutout e instancing | Teste alpha com depth write, atlas, instâncias agrupadas; MSAA alpha-to-coverage se suportado | [Three.js transparência](https://threejs.org/manual/pages/transparency.html), [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) |
| Vento | Flexão global, movimento de ramos e flutter local na GPU | [GPU Gems 3, Crysis](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) |
| Gramíneas | Fitas curvas afuniladas, ancoradas no solo; módulo de sub-bosque opcional | [GPU Gems, grass](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-7-rendering-countless-blades-waving-grass), [AMD GPUOpen](https://gpuopen.com/learn/mesh_shaders/mesh_shaders-procedural_grass_rendering/) |
| Direção artística | Referência, ciclo de vida, desenho de atlas e acabamento | [80 Level: estudo de folhagem estilizada](https://80.lv/articles/vegetation-study-crafting-stylized-foliage-from-scratch) |

As fontes demonstram técnicas, não resultados ou benchmarks do PolyCraft. Conferir APIs na versão Three.js instalada (r128); não copiar exemplos atuais sem adaptar.

## Perfis botânicos e silhuetas

Forma, espécie, poda, estilo e estágio são dimensões separadas. Os nomes atuais arredondado/rasteiro/vertical/hedge são formas, não espécies. Proposta inicial:

| Perfil | Estrutura | Folha / inflorescência | Fonte |
|---|---|---|---|
| Buxinho (Buxus sempervirens) | Denso, multirramificado, arredondado; tolera topiaria | Folhas pequenas, opostas, elípticas, margem inteira; flores discretas | [NC State](https://plants.ces.ncsu.edu/plants/buxus-sempervirens/) |
| Azaleia (Rhododendron indicum) | Compacta, crescimento simpodial, raminhos e folhas em camadas | Folhas alternas estreitas; corola em funil com cinco lobos, botão e manchas | [NC State](https://plants.ces.ncsu.edu/plants/rhododendron-indicum/) |
| Hortênsia (Hydrangea macrophylla) | Multicaules, arredondada, folhas grandes | Folhas opostas serradas; inflorescências mophead e lacecap; separar flores férteis e sépalas vistosas | [NC State](https://plants.ces.ncsu.edu/plants/hydrangea-macrophylla/), [Oregon State](https://landscapeplants.oregonstate.edu/plants/hydrangea-macrophylla) |
| Zimbro rasteiro | Ramos horizontais próximos ao solo | Folhagem de conífera, não folha larga genérica | [NC State](https://plants.ces.ncsu.edu/plants/juniperus-horizontalis/) |
| Loropétalo | Ramos arqueados, hábito arbustivo | Folhas ovais verdes ou vinho, flores em tiras | [NC State](https://plants.ces.ncsu.edu/plants/loropetalum-chinense/) |
| Espireia | Ramificação arqueada ou compacta conforme cultivar | Folhas e cachos específicos, não usar mesma corola universal | [NC State](https://plants.ces.ncsu.edu/plants/spiraea/) |

P0: buxinho, azaleia, hortênsia e um arbusto silvestre genérico. P1: zimbro rasteiro, loropétalo, espireia, duranta, lavanda e variantes de topiaria. Cercas vivas modulares são composição de arbustos/poda por caminho e conectores; não apenas uma massa retangular. Capim e samambaias não são órgãos de arbustos lenhosos: oferecer sub-bosque opcional separado, com seed, densidade, escala e colisão próprias.

## Pipeline V2 proposto

1. Validar receita versionada e sub-seeds por órgão. Gerar origem de cada haste dentro de raio basal. Aplicar perfil de crescimento (arredondado, arqueado, vertical, rasteiro, aparado). Nunca gerar tronco central obrigatório.
2. Construir grafo de eixos com IDs estáveis, pai, posição, tangente, comprimento, raio e idade. MVP: regras recursivas de dois ou três níveis, curvatura e queda gravitacional. Depois Space Colonization multirraiz em grade espacial, com atração e distância de remoção; limitar iterações.
3. Calcular raios de baixo para cima; hipótese de pipe model: r_p = (soma r_filhos^q)^(1/q), q inicial 2, mais raio mínimo e afunilamento. É aproximação artística; não simulação fisiológica. Gerar sweeps de poucos lados nos ramos finos.
4. Fixar folhas nos nós por filotaxia alterna, oposta, decussada ou verticilada conforme perfil. Eixo local por transporte paralelo, pecíolo, comprimento, largura, curvatura longitudinal/transversal e nervura. Usar perfis elíptico, lanceolado, serrado e acicular. Distribuir cor por idade/exposição, não ruído por triângulo no Stylized.
5. Fixar botões e inflorescências a nós válidos. Azaleia: funil e cinco lobos, estames estilizados; hortênsia: pedúnculos que sustentam pequenas flores/sépalas, mophead ou lacecap, não esferas rosa. Estágios distintos: broto, folhagem, botão, florada, pós-florada, dormência.
6. Escolher representação por estilo e LOD: malhas, cards recortados, clusters baked ou voxelização sólida. Manter IDs de órgãos e contorno visual; não reamostrar tudo quando alterar material. Bakes RGBA, normal, roughness e máscara de transmissão; dilatar bordas transparentes e testar mipmaps.
7. Renderizar em lotes por material; avaliar instancing para folhas e flores, agrupamento para galhos e atlas. Usar alphaTest (não mistura alpha por padrão), DoubleSide onde necessário, depthWrite, normal maps e transmissão aproximada; validar sombras com mesmo recorte e deformação do material principal. Implementar vento com pesos locais e fases por ramo. Exportar pose de repouso, JSON, GLB e OBJ conforme capacidade.

### Contratos propostos

`ShrubSkeleton`: nodes, branches, leafAnchors, flowerAnchors, envelope, bounds. Cada âncora guarda branchId, t, posição, orientação, tamanho, tipo e seed. `ShrubStylePolicy`: woodRepresentation, leafRepresentation, flowerRepresentation, materialProfile, lodPolicy. `ShrubRecipeV2`: perfil botânico, hábito, parâmetros, style, styleOptions, seed, lod. Importação V1 mantém gerador V1; migração V2 explícita, sem sobrescrever arquivos antigos.

## Política visual por estilo

| Estilo | Madeira | Folhas e flores | Material / controles propostos |
|---|---|---|---|
| Stylized denso | Muitas hastes secundárias finas, sem copa opaca | Folhas reais curvas, alternadas com pequenos sprays texturizados; flores 3D próximas e bake distante | PBR, albedo/normal/roughness, transmissão; densidade, tamanho, cobertura, rugosidade, translucidez |
| Cartoon Cozy | Hastes robustas e curvas simplificadas | Grupos coesos de folhas grandes esculpidas; massas discretas opcionais; pétalas exageradas | Paleta planejada, gradientes, proporção/exagero, lobos e forma da folha |
| Low Poly Faceted | Poucos lados e ramos selecionados | Folhas de 2–4 triângulos ou pequenos clusters recortados; inflorescência econômica | Facetas, orçamento de triângulos, cor por grupo, contraste |
| Hand Painted | Galhos com textura direcional | Sprays em atlas pintado e curvado, folhas e pétalas com silhueta legível | Pinceladas, variação de pigmento, nervuras, paleta, recorte alpha |
| Toon Fantasy | Silhueta gráfica clara | Grupos de folhas maiores, espaços negativos; flores simples e reconhecíveis | Faixas de iluminação, cor de sombra, bordas opcionais; não contornar cada folha pequena |
| Voxel | Hastes discretizadas e conectadas | Folhagem em células ocupadas, flores como agrupamentos de blocos | Paleta, resolução, ocupação, greedy meshing; animar grupos sem dobrar cubos |
| Retro PS1 | Ramos econômicos quantizados | Cards de ramos e folhas em atlas 32–128 px, flores simplificadas | Nearest, paleta, alpha cutout, dithering e precisão opcional; efeitos não obrigatórios |

## Parâmetros iniciais (propostas para ajuste, não intervalos botânicos medidos)

| Grupo | Parâmetros sugeridos |
|---|---|
| Dimensões e hábito | height/width/depth em m, baseSpread 0–1, crownEnvelope, pruningShape, groundClearance |
| Ramificação | stemCount 3–16, branchLevels 1–4, branchesPerNode 1–4, internodeLength 0,015–0,20 m, branchAngle 15–85°, stemRadius 0,003–0,08 m, taper 0–1, droop 0–1 |
| Crescimento | attractionCount 100–1500, influenceRadius e killRadius em metros proporcionais ao tamanho, stepLength, maxIterations, apicalDominance 0–1, phototropism 0–1 |
| Folhas | phyllotaxis, leafLength 0,008–0,25 m, widthRatio 0,2–0,9, petioleLength, leavesPerNode, curl/cup 0–1, serration, leafDensity, innerDensity, overlapLimit |
| Florada | bloomStage, bloomProbability 0–1, flowerDiameter, tubeRatio, lobes, budRatio, clusterType, flowersPerCluster, clusterSpread, pedicelLength, colorVariation |
| Material | leafHue, ageGradient, roughness, normalStrength, transmission, atlasResolution 256–1024, alphaCutoff |
| Vento e cenário | windStrength, direction, gust, stemStiffness, twigStiffness, leafFlutter, groundCoverEnabled, groundCoverDensity |
| Estilo e LOD | styleOptions validadas por estilo; triangleBudget, leafMode (mesh/card/hybrid), clusterLod, autoLod, seed |

Mostrar só parâmetros efetivos; comprimento da folha e da haste em metros, ângulos em graus na UI, radianos no núcleo. Limitar combinações e orçamento antes de gerar; usar presets e campos precisos, atualização automática, worker para tarefas pesadas. Densidade zero deve realmente remover folhas/flores sem remover madeira. Seed e material não alteram o grafo indevidamente.

## LOD, materiais e orçamento

| Nível | Estratégia | Alvo preliminar de triângulos totais |
|---|---|---:|
| LOD0 | Hastes e galhos + folhas 3D ou híbridas + flores próximas | 2.000–8.000 |
| LOD1 | Podar ramos finos e usar sprays baked com mesma âncora | 500–2.000 |
| LOD2 | Poucos clusters recortados, preservar contorno e área aparente | 100–500 |
| LOD3 futuro | Impostor multivista e sombra simplificada | 2–24 |

Alvos de engenharia, não benchmarks. Exceções de close-up podem ultrapassar; Low Poly e Retro devem mirar parte inferior. Voxel exige orçamento por células e faces, não assumir equivalência. Instancing reduz chamadas de desenho, não triângulos nem overdraw. Medir p50/p95 de geração, FPS, tempo de GPU, memória, draw calls, triângulos e transparência em 1/50/200 arbustos no dispositivo de referência. A mesma seed deve reproduzir grafo e âncoras. Validar atributos, normais, UVs, faces degeneradas, suporte no solo, material disposal, animação e exportação.

## Plano de implementação e aceitação

| ID | Etapa | Critério |
|---|---|---|
| SHR-01 | Baseline V1 e contrato V2 | V1 preservada, matriz de testes e referências de carvalho/arbustos existentes; preview real WebGL |
| SHR-02 | Grafo multicaules e sweeps | Modo esqueleto; ramos conectados, afunilamento, sem haste suspensa; seed estável |
| SHR-03 | Folhas e filotaxia | Buxinho Stylized sem massas verdes opacas; folhas legíveis de perto, interior parcialmente visível |
| SHR-04 | Sprays, materiais e atlas | Recortes limpos, normal map, transmissão e sombras; modos mesh/card/hybrid comparáveis |
| SHR-05 | Azaleia e hortênsia | Corola tubular e inflorescências distintas, botões e pós-florada; folhas específicas |
| SHR-06 | Sete estilos | Aprovar cada representação com mesma espécie e seed; controles exclusivos realmente funcionais |
| SHR-07 | LOD, vento, exportação | Medições WebGL, estabilidade das âncoras, GLB/reimportação, animação sem deslocamento da base |
| SHR-08 | UI e catálogo | Prévia única, edição automática, esqueleto/wireframe, modo folha, preset, parâmetros filtrados e exportação |

Aprovar primeiro um buxinho Stylized de referência e a azaleia, em quatro vistas e detalhe, antes de generalizar. Nenhuma etapa está concluída. Pomares e gramíneas independentes continuam planejados.

## Referências fotográficas e artísticas

As páginas de NC State acima incluem fotografias com autores e licenças individuais. Consultar as condições antes de reutilizar em texturas. Imagens da Wikimedia Commons na biblioteca são referência visual, não modelos ou atlas do projeto. [Buxinho: Wouter Hagens, CC BY-SA 3.0](https://commons.wikimedia.org/wiki/File:Buxus_sempervirens_B.jpg); [Azaleia: Fanghong, CC BY-SA 3.0](https://commons.wikimedia.org/wiki/File:RhododendronSimsiiFlowers.jpg); [Hortênsia: Pancrat, CC BY-SA 3.0](https://commons.wikimedia.org/wiki/File:Hydrangea_macrophylla_fleurs.jpg). Referências de jogos: [Animal Crossing](https://animalcrossing.nintendo.com/new-horizons/explore/), [Palia](https://palia.com/news/dev-update-6), [Tiny Glade](https://store.steampowered.com/app/2198150/Tiny_Glade/), [Wind Waker](https://iwataasks.nintendo.com/interviews/wiiu/wind-waker/0/0/). Estudar silhueta e textura; não copiar assets.

## Primeira entrega experimental: Buxinho V2

Implementação inicial de SHR-01 a SHR-04, sem aprovação artística ou conclusão dos critérios de aceite. Contrato V2 opt-in para perfil arredondado Stylized denso sem florada; V1 e os demais estilos continuam disponíveis. O laboratório abre no Buxinho V2 e permite comparar com V1. Não houve migração de receitas. Selecionar outro estilo na V2 retorna ao perfil V1; outros estilos ainda não foram reconstruídos sobre o novo grafo.

O módulo `boxwood-v2.ts` gera um grafo multicaules por regras hierárquicas, curvas cúbicas, limites de envelope e raios condicionados ao pai; não implementa Space Colonization completo nem pipe model de baixo para cima. Cada folha tem ID, branchId, posição paramétrica, orientação, dimensões e pigmento. Filotaxia em pares opostos com orientação alternada. Folhas curvas com UV próprias, sem crownVolume opaco. Os LODs mantêm os ramos que suportam as folhas, reduzindo seções e amostragem de pares; ainda não utilizam atlas de sprays. O material `boxwood-material.ts` cria albedo neutro multiplicador, normal e roughness de 128² por UV, com nervura central e laterais. Não há transmissão física, pecíolos independentes ou bake de galhos ainda.

Sete parâmetros: branchLevels (1–3), branchAngle (20–75°), baseSpread (0,05–0,45), internode (0,015–0,09 m), leafWidthRatio (0,35–0,85), leafCurl (0–1), leafGloss (0–1). Densidade permite zero; folha mínima 0,012 m na V2. Interface de edição automática, catálogo, seletor de versão, modo esqueleto e controles específicos. Flores ocultas na V2, pois azaleias e hortênsias continuam V1. Vento CPU reaproveitado; sem implementação nova de gramíneas ou pomar.

### Evidência da prévia independente

A prévia HTML foi adaptada da anterior, com tradução local da lógica do novo módulo para JavaScript e dependências antigas, sem comparação byte a byte com a branch. Chromium Canvas via set_content, não WebGL. Seed PC-BOXWOOD-002, dimensões nominais 0,9 × 1,15 × 1,05 m, 9 hastes, 3 níveis, folha 0,055 m, densidade 0,94. Captura final: 458 segmentos, 2.308 folhas lógicas, altura medida 0,94 m. A revisão inicial baixou a ramificação, acrescentou folhas nos ramos primários e reduziu a tesselação foliar. Os mapas PBR foram adicionados depois da captura e não são representados na prévia.

| LOD | Triângulos na prévia | Alvo inicial |
|---|---:|---:|
| 0 | 29.888 | 2.000–8.000 |
| 1 | 12.448 | 500–2.000 |
| 2 | 9.784 | 100–500 |

Modo esqueleto: 11.424 triângulos. Ensaios locais: três LODs com atributos finitos e índices válidos; determinismo da geração padrão; densidade zero deixa apenas madeira; seleção V1/V2 e mudança automática de três para dois níveis (15.288 triângulos), sem erro JS observado. Testes Node de contrato/grafo/geometria/mapas adicionados na branch, mas não executados no repositório. O terminal não resolve GitHub; dependências, npm test/build e WebGL do aplicativo seguem pendentes. Não é benchmark de FPS.

**Avaliação:** folhas reconhecíveis e ausência de massas opacas, porém copa aberta, base ainda muito exposta, aparência facetada na prévia e custo excessivo. O próximo refinamento deve melhorar a distribuição próxima ao chão e implementar sprays de ramos com bake RGBA/normal e LOD por grupos; não avançar para outros estilos ou espécies sem validar visualmente. SHR-01 a SHR-04 parcialmente implementados; SHR-05 a SHR-08 ainda abertos.

## Arbustos V3: seis perfis, sete estilos e folhagem híbrida

A V3 substitui as massas opacas da V1 por grafo multicaules em todos os seis perfis. A azaleia possui folhas alternadas e corolas tubulares; a hortênsia tem folhas largas serradas e flores de quatro lobos em pedicelos. Rasteiro, vertical e cerca viva têm envelopes e distribuição basal próprios. V1 e buxinho V2 permanecem importáveis. O controle de estilo não altera o grafo subjacente. Cartoon usa folhas ampliadas, Low Poly folhas facetadas, Toon folhas gráficas com material discreto, Voxel voxelização de superfície e vento desligado, Hand Painted e Retro folhas recortadas por textura; Stylized usa folhas curvas e mapas PBR. Não são modelos artisticamente aprovados.

### Sprays reais nos LODs

Receitas V3 antigas sem `foliageMode` continuam individuais. Novas receitas adotam `hybrid` por padrão, selecionável no inspetor para Stylized, Hand Painted e Retro PS1. LOD0 permanece igual. LOD1 conserva hastes e ramos primários; LOD2 conserva hastes e incorpora flores, pedicelos e madeira fina no atlas. Cada grupo é rasterizado em duas projeções ortogonais com teste de profundidade, UVs por tile, albedo RGBA, normal map e dilatação RGB em bordas transparentes. Albedo linear, alphaTest e customDepthMaterial para sombra recortada. Retro utiliza nearest e paleta reduzida, sem normal map. Voxel, Cartoon, Toon e Low Poly mantêm as representações anteriores. Os estágios sem folhas e densidade zero não ativam sprays.

### Evidência geométrica isolada

Executadas 126 combinações (6 tipos × 7 estilos × 3 LODs), 36 atlas híbridos, com atributos finitos, índices e UVs válidos, transparência e tamanho do atlas até 2048 px. Fonte dos oito módulos puros buscada no commit beb5894103a59c8bfa72e5bdea9ace9b544701dd; execução em V8 após remoção manual das anotações TypeScript e imports/exports, sem transpiler oficial. Comparação de determinismo do buxinho em LOD1 e LOD2, e presença de florada nos seis LOD2 híbridos floridos. Não equivale a npm test, checagem TypeScript completa ou render WebGL.

| Modelo | LOD | Individual (tris) | Híbrido (tris) | Cards | Atlas (px) |
|---|---:|---:|---:|---:|---:|
| Arredondado | 1 | 7464 | 1476 | 90 | 1280 |
| Arredondado | 2 | 1760 | 252 | 18 | 320 |
| Rasteiro | 1 | 4088 | 1312 | 80 | 1152 |
| Rasteiro | 2 | 1360 | 224 | 16 | 256 |
| Vertical | 1 | 3912 | 1312 | 80 | 1152 |
| Vertical | 2 | 1352 | 224 | 16 | 256 |
| Cerca viva | 1 | 9312 | 1968 | 120 | 1408 |
| Cerca viva | 2 | 2352 | 336 | 24 | 320 |
| Azaleia | 1 | 5032 | 3424 | 80 | 1152 |
| Azaleia | 2 | 2172 | 224 | 16 | 512 |
| Hortênsia | 1 | 4632 | 3732 | 54 | 1024 |
| Hortênsia | 2 | 1760 | 252 | 18 | 640 |

Seed PC-SPRAY-TEST, preset Stylized. [Acervo de atlas gerados](../pesquisa/sprays.html) mostra amostras reduzidas do rasterizador, não renders 3D. LOD2 dos seis perfis ficou abaixo do teto proposto de 500 triângulos neste ensaio. LOD1 florido e LOD0 permanecem acima das metas. O bake CPU é síncrono, aloca atlas por asset e não usa mipmaps, cache, GPU wind, atlas compartilhado ou GLB; custo de memória, overdraw, qualidade de sombra, brilho, orientação e transições ainda precisam de WebGL. A aparência dos cards em outros ângulos não está aprovada. A versão Retro híbrida não quantiza a madeira retida do mesmo modo que o LOD individual; refinamento pendente. `npm test` e `npm run build` não foram executados: checkout do terminal bloqueado por DNS. Testes Node adicionados, aguardando execução no ambiente do projeto. SHR-01 a SHR-08 parcialmente implementados, sem aceite artístico.

## V3: acabamento orgânico e refinamento do LOD0

Receitas novas V3 incluem `refinement: {baseFill, crownFill, detail}`. As anteriores sem esse campo mantêm a geometria original. Perfil orgânico adaptativo reduz subdivisões distais, redistribui pontos de inserção, alonga brotos primários inferiores e aumenta a cobertura basal com ramos conectados. O segundo controle busca regiões vazias do envelope, escolhe um ramo pai próximo e acrescenta um broto determinístico com raio afunilado. Não é Space Colonization completo. O perfil alto detalhe mantém maior tesselação; não promete contagem inferior ao V3 original. Controles de preenchimento inferior e lacunas variam de 0 a 1, com presets por hábito. As formas de crescimento, os sete estilos e os LODs híbridos permanecem distintos.

Pecíolos afunilados conectam lâminas curvas nos estilos com folhas 3D. O detalhe adaptativo depende do tamanho foliar, da espécie e do estilo. Hortênsia: quatro sépalas modeladas separadamente, com nervura elevada, concavidade e centro, mais variação de rotação por flor; a azaleia mantém corola em funil com redução adaptativa de seções. Os materiais florais Stylized, Hand Painted e Retro receberam mapas procedurais próprios com pigmento, fibras e variação na garganta. O perfil Retro preserva resolução nearest e paleta. Toon, Cartoon, Low Poly e Voxel continuam com políticas próprias. Não houve render WebGL novo.

### Evidência isolada e comparação

Seed PC-CLOSEUP-TEST, Stylized, LOD0; comparações com mesmos parâmetros nominais. As folhas inferiores são âncoras com y menor que 30% da altura nominal. Não é uma medida direta de área visível. A redução de triângulos não representa FPS.

| Perfil | Original (tris) | Adaptativo (tris) | Alto detalhe (tris) | Folhas inferiores antes | Folhas inferiores depois | Brotos de lacuna |
|---|---:|---:|---:|---:|---:|---:|
| Arredondado | 35592 | 21260 | 36080 | 218 | 364 | 5 |
| Rasteiro | 13856 | 12584 | 21068 | 278 | 540 | 15 |
| Vertical | 12488 | 11076 | 16560 | 110 | 186 | 19 |
| Cerca viva | 39824 | 26832 | 45216 | 574 | 860 | 18 |
| Azaleia | 13136 | 11006 | 16316 | 38 | 103 | 13 |
| Hortênsia | 20520 | 12300 | 20128 | 8 | 54 | 7 |

[Comparação visual CPU dos seis perfis](../pesquisa/arbustos-closeup.html): projeção ortográfica com z-buffer, cores de vértice, normais e mesma câmera para cada par. A forma permanece aberta em alguns setores; os modelos ainda não possuem acabamento aprovado. As imagens não simulam os materiais Three.js nem iluminação real.

Ensaios isolados dos nove módulos puros: 126 combinações (6 × 7 × 3), 36 atlas; atributos finitos, índices válidos, ramos conectados e dentro do limite de profundidade, âncoras com pai existente, transparência nos atlas, LOD2 híbrido até 500 tris na seed testada. Determinismo e grafo independente de estilo/LOD verificados nos seis perfis Stylized. O modo legado gerou resultados byte a byte equivalentes na comparação JSON de 126 combinações com o código anterior `3c850c3`, usando os mesmos módulos auxiliares inalterados. Os módulos TypeScript foram executados em V8 após remoção manual das anotações e imports; isso não substitui compilação oficial. Testes de regressão adicionados. Checkout local ainda bloqueado por DNS, portanto npm test/build/WebGL não executados.

**Pendências:** todos os LOD0 adaptativos ainda ultrapassam o teto de 8.000 tris; a cerca viva e o buxinho são mais caros. A forma vertical e a azaleia ainda precisam de maior coerência da silhueta; verificar iluminação traseira e nervuras no renderizador real. A tesselação de alto detalhe é opcional e pode elevar custo. Próximo: validação WebGL, redução geométrica por importância visual e materiais específicos, cache/worker e exportação GLB. Sem aprovação artística.
