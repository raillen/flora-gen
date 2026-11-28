# Vegetação de alta qualidade: pesquisa, parâmetros e direção técnica

[Catálogo](README.md) · [Estado da implementação](ENTREGA_ARVORES.md) · [Flores volumétricas](FLORES_VOLUMETRICAS.md) · [Pomar futuro](POMARES.md)

**Decisão recomendada:** preservar receitas V1–V4 e substituir a representação visual da próxima versão por estrutura lenhosa convincente, materiais PBR botânicos e folhagem híbrida. A V4 é experimental, não aprovada artisticamente. Esta pesquisa consolida as conversas e referências consultadas em novembro de 2026. O roadmap controla o estado de entrega; este guia contém as especificações propostas, não uma declaração de funcionalidades prontas.

## 1. Diagnóstico e direção artística

V1/V2: copas poliédricas, troncos cônicos, raízes pouco integradas, espécies diferenciadas principalmente por proporção e cor. V3: cartões alpha e vento CPU; aparência depende da qualidade dos atlas e de sua distribuição. V4: mapas de casca albedo/normal/roughness, controles de variedade, ipês ornamentais e atlas floral separado. A captura de revisão fornecida pelo mantenedor mostra copa floral densa, placas repetidas, flores alongadas vistas de lado e um tronco pouco expressivo. A imagem por si só não estabelece se o problema é shader, Canvas ou WebGL. A geometria V4 confirma cartões com grade 2×2, abaulamento central, e atlas com 23 flores por célula. Aumentar densidade não resolve a orientação independente das flores.

Meta: High Quality Stylized, consistente com Tiny Glade, Palia, Animal Crossing, Synty e jogos comerciais de vegetação estilizada. Estudar silhueta, anatomia, escala, material, iluminação e espaços negativos; não copiar assets protegidos. Aprovar um carvalho e um ipê-amarelo em vistas reais do Three.js antes de generalizar. Evitar a troca de um volume sólido por uma coleção de placas igualmente artificiais.

## 2. Técnicas e ordem de investimento

Notas subjetivas de impacto visual, facilidade e reuso (0–10), não benchmarks. A ordem original é preservada como referência; flores 3D híbridas tornam-se prioridade adicional para V5.

| Técnica | Visual | Facilidade | Reuso | Aplicação |
|---|---:|---:|---:|---|
| Leaf clusters RGBA | 10 | 10 | 10 | Folhas e cachos em pequenas regiões |
| Atlas de folhagem | 10 | 9 | 10 | Variações, estações e menos materiais |
| Crossed Cards | 10 | 10 | 9 | Planos cruzados com pivô comum |
| Casca PBR | 10 | 9 | 10 | Cor, relevo, roughness |
| Normal Editing | 10 | 9 | 9 | Normais de copa, sem apagar detalhe local |
| Vertex Colors | 9 | 10 | 10 | Gradientes, oclusão aproximada e tint |
| Reutilização de algoritmos MIT | 10 | 8 | 10 | Avaliar compatibilidade/licenças antes de integrar |
| Alpha Test | 9 | 10 | 10 | Recorte de opacidade com escrita de profundidade |
| Instancing/batching | 8 | 9 | 10 | Flores, folhas, galhos pequenos e props |
| Pipe Model | 8 | 9 | 9 | Relação de raios em bifurcações |
| Weber–Penn | 10 | 7 | 10 | Parâmetros de crescimento por espécie |
| Vento no vertex shader | 9 | 8 | 9 | Flexão coerente e vibração de pontas |
| Backlighting | 9 | 8 | 8 | Transmissão estilizada de luz |
| Space Colonization | 9 | 6 | 8 | Ocupação de volume e silhueta |
| Bake de clusters | 9 | 7 | 9 | Atlas derivados de geometria 3D |
| Impostores | 8 | 7 | 10 | Florestas e cenas distantes |
| SDF smooth union | 9 | 5 | 7 | Fusão orgânica de raízes e junções |
| Marching Cubes | 8 | 4 | 6 | Extração de superfícies implícitas |
| Crescimento simulado | 9 | 3 | 5 | Luz, gravidade e competição |

## 3. Estrutura lenhosa

- P0: grafo hierárquico estável por seed, perfil de espécie, curvas Bézier/Catmull-Rom, sweep/loft com anéis adaptativos, seção irregular, afunilamento e base alargada. Recalcular normais com derivadas ou solda de costura, separar normais das tampas e UVs em metros. Testar winding e continuidade.
- P0: usar aproximação pipe model, r_pai² ≈ soma de r_filho², com limites e área reservada ao eixo principal. Não é uma lei universal exata. Garantir que ramos não surjam de terminais mais finos que eles.
- P1: bifurcação, múltiplos líderes, níveis de ramificação, assimetria, torção, nós e cicatrizes. Interseções encobertas são solução inicial, não equivalem a malha fundida. Avaliar união local por remalhagem ou SDF suave e transição das raízes.
- P1: Weber–Penn e L-systems para perfis declarativos. Space Colonization com atração em volume e busca espacial para copa orgânica. Limitar iterações, raio de atração, distância de eliminação e evitar ramos órfãos.
- P2/P3: Marching Cubes em volumes locais (não remalhar árvore toda sem necessidade), crescimento competitivo e simulação de gravidade/luz.

## 4. Biblioteca botânica e materiais

Não exigir que todo pixel seja gerado durante a execução. A composição e a geometria continuam procedurais; texturas-base originais, geradas por IA, CC0 ou bake de malhas podem ser compartilhadas. Canvas/GLSL para variações, combinação de máscaras e estações. Fotogrametria própria é opção futura. Não reutilizar arte comercial sem licença.

| Canal | Resolução de trabalho sugerida | Finalidade |
|---|---|---|
| Casca albedo | 2048² | Cor sem luz direcional fixa; pigmento e líquens |
| Casca normal/height | 2048² | Relevo multiescala e fissuras reais |
| Roughness/AO | 1024² | Variação de reflexão e oclusão local |
| Folhagem RGBA | 2048² | Silhueta, nervuras, agrupamentos |
| Flores RGBA/normal | 2048² | Pétalas, garganta, recorte e detalhe |
| Thickness/transmissão | 1024² | Luz traseira aproximada |
| Depth/normal de impostor | por LOD | Paralaxe e iluminação distantes |

Resoluções são hipóteses; V4 gera casca 1024², e atlas 1024². Medir memória e evitar recriar mapas a cada slider. Cache por espécie/perfil/estação/material com ownership e descarte explícitos. Usar sRGB apenas em albedo/emissivo, linear em normal/roughness/height/AO. Normal map em espaço tangente e convenção Y testada; não usar albedo como altura. Empacotar ORM (occlusion/roughness/metalness) quando exportador suportar, metalness zero para tecido vegetal. Usar AO em UV adequado (uv2 no r128), não escurecer toda a copa indiscriminadamente.

### Casca

Gerar placas de casca irregulares com fissuras verticais e transversais, ruído periódico deformado, escamas, fibras, microgranulação e variação por idade. Perfis: carvalho (sulcos profundos), salgueiro (fissuras longas), bordo (placas), bétula (lenticelas horizontais e descamação), ipê (casca cinza/acastanhada fissurada). Musgo e líquens por máscaras de umidade, altura e orientação; não repetir a mesma mancha em todo ramo. Cicatrizes, nós, cavidades, madeira exposta, cortes com anéis em material próprio. Albedo e normal derivados de campos coerentes sem sombras direcionais queimadas. Usar tile em metros, não esticar o mesmo mapa para todos os raios. Triplanar ou UV local nas raízes unidas; bake UV para GLB. Comparar com materiais CC0 de alta qualidade antes de inventar ruído adicional.

### Folhagem

Atlas RGBA com folhas específicas e pequenos sprays, variação de escala e rotação por seed, formas de folha lobada/serrilhada/estreita/palmada, nervuras, recortes e cores sazonais. Células com gutters e dilatação de RGB sob alpha zero; mipmaps com cobertura alpha preservada quando possível. Começar com 4–16 células; 2048²/4×4 = 512² por célula antes das margens. Cutout contornado reduz overdraw. Alternar folhas reais próximas, cards curvos, crossed cards e clouds. Não criar Sprite por folha. Separar mapas/UVs da geometria e parâmetros de cor. Revisar normal editing local/global, double-sided lighting, backlighting aproximado e vertex colors. Especificação das flores em [FLORES_VOLUMETRICAS.md](FLORES_VOLUMETRICAS.md).

## 5. Parâmetros e identidade de espécies

Separar espécie/perfil botânico, forma (árvore, arbusto; pomar futuramente), estilo geométrico (HQ stylized, faceted, voxel), shader (Standard, Toon, Hand Painted, Retro), paleta, idade, condição, fenologia, LOD. Não acoplar estação à floração universal. V4 contém os seguintes controles básicos/avançados: seed, species, ornamental, form, age, season, health, height, trunkRadius, curvature, crownWidth, density, rootExposure, branchStart, branchSpread, asymmetry, leafDensity, leafScale, flowerDensity, flowerScale, barkRelief, moss, crownShape, bloomStage. Controle de vento não é parte da receita persistida atual. V4 usa cinco presets de copa (natural, arredondada, colunar, aberta, espalhada) e cinco estágios (folhagem, botões, florada, pós-florada, nua). A interpretação dos perfis é artística, não simulação botânica exata.

| Grupo | Próximos controles | Prioridade proposta |
|---|---|---|
| Tronco | taper, inclinação, torção, espessura, altura de bifurcação | P0/P1 |
| Raiz | quantidade, comprimento, exposição, abertura, fusão | P1 |
| Casca | escala UV, relevo, rugosidade, umidade, musgo, líquen, escamas, nós/cicatrizes | P0/P1 |
| Copa | altura, largura, profundidade, forma, assimetria, vazios, silhueta | P0 |
| Galhos | início, comprimento, ângulo, níveis, curvatura, número de líderes, gravidade | P0/P1 |
| Folhas | densidade, escala, formato, orientação, dobra, curl, twist, cor, cobertura | P0 |
| Flores | estágio, densidade, tamanho, cor, abertura, pétalas/lobos, garganta, volume do cacho | P0 |
| Detalhes florais | botões, murcha, pétalas caídas, distribuição por ramo | P1 |
| Vento | intensidade, direção, velocidade, rigidez, fase, rajada, flutter | P0/P1 |
| Ambiente | direção de luz/crescimento, inclinação do terreno, espaçamento | P2 |

Separar densidade de galhos de densidade de folhas/flores; não alterar o esqueleto ao trocar a fase. Sub-seeds por ramo, âncora e componente, em vez de compartilhar fluxo RNG que muda com outra opção. Validar parâmetros na borda, versão de receita nova para alterações de saída. Variantes devem ter silhuetas e perfis reconhecíveis, não apenas cores diferentes.

## 6. Catálogo de espécies e formas

Prioridade interna à família de árvores, não altera as 138 famílias do roadmap.

| Perfil | Estado/prioridade | Direção de implementação |
|---|---|---|
| Carvalho | V1–V4 experimental; referência P0 | copa larga, galhos robustos, folha lobada e casca fissurada |
| Salgueiro | V1–V4 experimental | ramos e sprays pendentes, folhas estreitas |
| Bordo | V1–V4 experimental | folhas palmadas recortadas, cor outonal |
| Bétula | V1–V4 experimental | tronco claro, marcas horizontais, copa leve |
| Ipê-amarelo | V4 experimental; referência floral P0 | corolas amarelas tubulares, pouca folhagem na florada |
| Ipê-rosa | V4 experimental | tons rosados, variar morfologia após revisão botânica |
| Ipê-roxo | V4 experimental | tons violeta, cachos e ramos visíveis |
| Ipê-branco | V4 experimental | branco/creme, evitar perda de detalhe por exposição |
| Jacarandá-mimoso | P0 após ipê | panículas azul-violeta, folha composta delicada |
| Flamboyant | P0 após ipê | copa horizontal larga, flor vermelha/alaranjada |
| Cerejeira ornamental | P0 após ipê | florada delicada, pétalas abertas e ramos finos |
| Quaresmeira | P1 | flores roxas/rosadas, copa com folhas |
| Manacá-da-serra | P1 | mistura de flores brancas, rosas e violetas |
| Magnólia | P1 | corolas grandes, pétalas/ tépalas espessas |
| Paineira | P1 | tronco alargado, espinhos opcionais, flores rosa |
| Acácia | P1 | folhas finas e inflorescências amarelas (perfil por espécie) |
| Primavera/bougainvillea | P1 | arbusto/trepadeira conduzida, brácteas coloridas |
| Araucária | P1, família coníferas | verticilos e copa em candelabro |
| Baobá | P2 | tronco monumental e copa sazonal |
| Figueira | P2 | copa extensa, raízes aéreas em perfis pertinentes |
| Eucalipto | P2 | tronco alto, descamação e folhas alongadas |
| Jatobá | P2 | estrutura robusta e copa ampla |
| Sequoia | P2, coníferas | tronco alto, casca espessa |
| Bonsai | P2, forma de cultivo | copa podada, proporção miniaturizada e vaso |

Ipês V4 são quatro presets ornamentais de cor sobre perfil comum, não quatro espécies taxonômicas verificadas. Estudar referências por espécie antes de diferenciar a anatomia. Coníferas futuras: pinheiro, abeto, cipreste, araucária; arbustos: arredondado, alongado, florido; demais vegetais: palmeiras, samambaias, cactos, trepadeiras, gramíneas e plantas aquáticas conforme guias P0/P1. Pomar separado: macieira, pereira, laranjeira, limoeiro, pessegueiro, mangueira, jabuticabeira, goiabeira, figueira, cerejeira frutífera, abacateiro, romãzeira. Ver especificação própria, sem implementação agora.

## 7. Vento, iluminação, LOD e exportação

V3/V4: deformação CPU espacial compartilhada, bases ancoradas e flutter crescente nas pontas; normais em repouso. P1: mover para GPU depois de medir. Atributos: branchPivot, branchStiffness, branchPhase, leafFlexibility, leafFlutter, altura normalizada e peso por vértice. Flexão do tronco baixa frequência, ramos médios, folhas/pétalas alta frequência. Filhos seguem pais; base da corola fica fixa à haste. Mesma transformação no depth/shadow pass, normais atualizadas/aproximadas e bounds conservadores. Respeitar pausa e reduced motion. Não prometer que onBeforeCompile/shaders exportam animação automaticamente.

Começar com MeshStandardMaterial, map RGBA, alphaTest ~0.4, transparent=false, depthWrite=true e DoubleSide quando necessário. Usar normal map, luz ambiente e direcional calibradas. Alpha-to-coverage requer suporte/MSAA; testar na revisão instalada. Evitar emissivo exagerado que apaga relevo. Backlight estilizado usa espessura e luz traseira; não chamar de SSS físico. Fading angular/dither e normais ruidosas são experimentos para LODs com cards, não solução próxima.

| LOD | Representação | Hipótese de triângulos por árvore |
|---|---|---:|
| 0 | Madeira detalhada + corolas/folhas híbridas | 8.000–30.000 (até 40.000 em protótipo artístico) |
| 1 | Madeira simplificada + clusters | 2.000–8.000 (até 12.000 na fase experimental) |
| 2 | Poucos clusters/crossed cards | 500–2.000 (até 3.000 experimental) |
| 3 | Impostor multivista | 2–12 |

Estes substituem os alvos antigos apenas como hipóteses para vegetação de alta qualidade; orçamentos da fundação geral permanecem para props simples. Medir também cobertura de pixels, overdraw, tempo GPU/CPU, memória, draw calls, build e tempo de geração. Usar recorte de malha (cutout), batching e instancing quando exportador permitir; LODs devem preservar silhueta/posições principais. LOD3 pode usar atlas multivista octaédrico, normal/depth, crossfade; não prioridade antes da qualidade próxima.

Exportação: OBJ atual é estático, PNGs separados. GLB deve levar baseColor alpha MASK, doubleSided, normal/roughness, UVs, cores, transformações. Validar instâncias expandindo ou usando extensão suportada. Billboards dinâmicos e vento customizado exigem metadados/runtime ou bake de pose/animação suportada. Exportar geometria estática equivalente; testar Blender/Godot e glTF Validator. Manter Three.js r128 por enquanto, avaliar migração isolada; não usar APIs modernas de cor, WebGPU e extensões sem checar revisão.

## 8. Projetos e referências verificadas

| Projeto | Aproveitamento |
|---|---|
| [EZ-Tree](https://github.com/dgreenheck/ez-tree) / [demo](https://eztree.dev/) | biblioteca Three.js, controles de ramos, LODs, exportação PNG/GLB; avaliar licença MIT e licenças por asset, API/revisão e testes isolados |
| [Fantasy Trees](https://github.com/petershk/fantasy-trees) | referência de raiz fundida, regras de crescimento, texturas procedurais, cards e fitas pendentes; MIT declarado; auditar dependências |
| [SeedThree](https://github.com/SkyeShark/SeedThree) | geração WebGPU, perfis botânicos e árvores com vento; estudar conceitos antes de portar |
| [SpeedTree: meshes](https://docs.unity.com/en-us/speedtree-modeler/10/meshes), [deformações](https://docs.unity.com/en-us/speedtree-modeler/10/leaf-mesh-generator-properties), [clusters](https://docs.unity.com/en-us/speedtree-modeler/10/clusters) | referências profissionais, não reutilizar código proprietário |
| [ambientCG](https://docs.ambientcg.com/license/) e [Poly Haven](https://polyhaven.com/license) | materiais CC0; registrar origem, autor, licença e arquivo |
| [Weber–Penn, 1995](https://doi.org/10.1145/218380.218427) | geração de árvores parametrizadas |
| [Runions et al., 2007](https://doi.org/10.2312/NPH/NPH07/063-070) | Space Colonization |
| [GPU Gems 3, Crysis](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) | animação e sombreamento de vegetação na GPU |
| [glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) | contrato interoperável de materiais, alpha e normais |

Nenhum código/asset externo foi importado nesta etapa. Benchmark comparativo das bibliotecas ainda pendente. Fixar commits e avisos de licença caso reutilize. Direção artística externa já consta em [REFERENCIAS_VISUAIS.md](REFERENCIAS_VISUAIS.md).

## 9. Arquitetura incremental e reuso

Receita → grafo de crescimento → madeira + âncoras botânicas → geradores de folhas/flores → mapas e materiais → LOD/vento → viewport e exportação. Extrair motores compartilhados somente quando houver consumidor real. Alpha cards/atlas/normal editing ajudam arbustos, flores e grama; sweep ajuda tubos/cordas; branching ajuda trepadeiras; SDF ajuda rochas e formas orgânicas; vento ajuda bandeiras/cortinas; instancing ajuda cercas, tijolos e telhas; impostores ajudam cenários distantes. Preservar editor de edifícios e contratos anteriores. A fila de trabalho vive no [ROADMAP](../../ROADMAP.md).

### Implementação experimental V7

O protótipo utiliza contrafortes como parte do mesmo sweep radial, raios de ramos limitados pelo pai e cascas celulares PBR. Parâmetros: rootFlare, rootCount, woodTwist, branchVariation, barkScale, barkFissures, lichen. Não confundir a continuidade da base com união das bifurcações ou o limite de raio com pipe model completo. Consulte [ENTREGA_ARVORES.md](ENTREGA_ARVORES.md) para evidências.

### Evolução experimental V8–V10

V8 testa união de campos de distância de curvas com surface nets; V9 testa arquitetura de copa e espaçamento de cachos; V10 testa fibras, intemperismo e luz traseira. Os limites e critérios de validação estão no [guia de entrega](ENTREGA_ARVORES.md). Não considerar esses protótipos uma aprovação visual ou simulação botânica.
