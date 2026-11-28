# Entrega experimental: árvores frondosas P0

[Índice](README.md) · [Fundação técnica](FUNDACAO_TECNICA.md) · [Roadmap](../../ROADMAP.md)

Branch: `feat/p0-procedural-props`. Primeira família da fila. O protótipo implementa um contrato específico para árvores que pode ser extraído quando uma segunda família o exigir. Não altera o catálogo de edifícios nem seus geradores.

## Implementado

- Receitas v1 validadas na borda, PRNG FNV-1a/Mulberry32 e sub-seeds por tronco, galho, raiz e copa.
- Quatro perfis de árvore (carvalho, salgueiro, bordo, bétula), galhos hierárquicos por curvas e tubos fechados com taper; copas facetadas deformadas, raízes, estação/idade/saúde, três LODs. Inverno e árvore morta não geram folhagem.
- Metadados: limites, dimensões, pivô, conector de chão, limites de colisão aproximados e slots de material. Até quatro meshes agrupadas por material.
- Laboratório `?props=trees`: seleção de espécie, seed, controles, vistas, órbita, métricas, importação e exportação JSON e exportação OBJ com UV e normais. Sem GLB/MTL nesta etapa.

## Revisão

O objetivo é validar o carvalho como referência antes de avançar para outras famílias. Os demais perfis são protótipos para comparar silhueta, não modelos botânicos completos. Faltam folhas individuais, frutos, vento, casca texturizada, outros estilos, GLB e integração plena ao catálogo. O LOD2 usa subconjuntos de galhos/copas, a validar em vista distante.

1. `npm ci`, `npm test`, `npm run build`.
2. `npm run dev` e abra o laboratório. Renderize o carvalho nas seeds PC-OAK-001 a PC-OAK-005, frente, lado, costas, topo e três quartos. Teste jovem/adulta/antiga, inverno/verão e saúde. Compare LODs com câmera e luz fixas.
3. Verifique ausência de galhos desconectados, copas flutuantes, superfícies invertidas e descontinuidades; confirme diferenças das quatro espécies. Meça tempo de geração e draw calls no hardware de destino.
4. Exporte OBJ, reimporte em ferramenta 3D e confirme UVs/normais; teste export/import JSON e restauração da seed. Verifique os quatro presets de edifícios no editor original.
5. Após revisão visual, decidir sobre integração de catálogo e GLB. Não marcar árvores concluídas antes de evidência. Coníferas e pedras são as próximas famílias na ordem do índice.

## Evidência e limites

A implementação e os testes foram adicionados na branch. A execução local não foi possível devido à ausência de acesso de rede para clonar o repositório/instalar dependências. Não há capturas reais nem aprovação artística ainda. Os orçamentos de LOD e critérios geométricos estão cobertos por testes propostos; seus resultados precisam ser executados e registrados.

## Iteração V2

Novas receitas usam generatorVersion 2; as receitas V1 continuam no caminho original. A V2 centraliza geometria em `tree-mesh-v2.ts` sem dependência de DOM ou Three.js. A integração transforma arrays de posição/UV/índices em BufferGeometry. Troncos usam curvas cúbicas, taper e alargamento basal; copas usam superfícies lobadas e o salgueiro possui volumes afunilados pendentes. Folhas dobradas são integradas às malhas por material no LOD0. Os LODs preservam os galhos primários e reduzem anéis, ramos secundários e folhas. O seletor Gerador alterna V1/V2 para comparar uma mesma seed.

O núcleo foi compilado localmente com TypeScript estrito. Foram verificadas 852 gerações isoladas da V2: 720 combinações (4 espécies × 4 estações × 3 condições × 3 LODs × 5 seeds), 120 casos adicionais de parâmetros extremos e 12 contagens de referência. Verificações: limites de triângulos, índices, posições e UVs finitos, áreas não degeneradas e determinismo por seed. Um HTML de prévia independente foi renderizado em Chromium; foram exercitados os seletores das quatro espécies, estação e LOD sem erros JavaScript. O blob do núcleo utilizado no HTML é idêntico ao do repositório (`1c7fdc9794df3609d3c882e1c3ad9312816ad347`). Esse HTML usa o mesmo núcleo, não o renderer Three.js; as capturas são referências geométricas, não validação do aplicativo completo. O ambiente continua sem acesso ao registro npm; npm test, npm run build, reimportação OBJ e testes WebGL do editor estão pendentes. Não considerar a família concluída. Faltam, entre outros, maior refinamento botânico, texturas de casca, vento e GLB.

### Métricas medidas no núcleo V2

Seed PC-OAK-001; parâmetros padrão de cada espécie, adulta e saudável; verão (bordo no outono).

| Espécie | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| Carvalho | 4.136 | 1.422 | 214 |
| Salgueiro | 4.136 | 1.422 | 214 |
| Bordo | 4.614 | 1.582 | 236 |
| Bétula | 4.136 | 1.422 | 214 |

Valores em triângulos. Não são medições de frame time ou draw calls do Three.js. Até quatro malhas de material. O HTML foi entregue separadamente ao mantenedor; nenhum serviço de hospedagem foi configurado.

## Iteração V3: mudança de direção artística

A V2 não foi aprovada visualmente. A V3 usa `vegetation-v3.ts` com malhas de madeira e cards curvos ancorados nos ramos, UVs de atlas, normais de copa e cor por vértice. `botanical-textures.ts` cria RGBA 1024×1024 (quatro sprays) e casca 512×512 com sulcos ou marcas de bétula, sem imagens externas. O laboratório oferece forma árvore/arbusto, vento de intensidade, velocidade e direção ajustáveis, pausa e PNGs. A deformação CPU usa campo espacial coerente entre madeira e folhas, com flutter crescente a partir da base de cada card; não é simulação física nem vento exportável. As normais ficam em repouso durante o vento. As receitas V1/V2 continuam disponíveis e a V3 é padrão para novos assets. O OBJ exporta a pose estática; PNGs são baixados separadamente. GLB, integração plena ao catálogo, textura normal dedicada, folhas mais refinadas, medição de overdraw e aprovação artística ainda pendentes. O build e a suíte completa exigem instalação de dependências.

### Revisão técnica e prévia independente

Refinamento após inspeção visual: folhas maiores e com variação cromática, menos hastes expostas em arbustos, salgueiro com comprimento limitado dos sprays pendentes, e casca com ruído periódico multiescala, fissuras e relevo. O gerador de geometria recebe uma fábrica de texturas opcional, preservando a independência do DOM. Os dois módulos de geometria e texturas foram compilados localmente sob TypeScript estrito. A prévia HTML entregue separadamente usa os mesmos módulos e oferece WebGL quando disponível, ou Canvas 2D aproximado (cards triangulados de forma simplificada e iluminação própria). O Chromium deste ambiente não ofereceu WebGL; no modo Canvas foram exercitados árvore/arbusto, quatro espécies, vento e retorno exato à pose de repouso, sem erros JS. O OBJ/JSON do editor Three.js e os testes/build completos continuam sem execução neste ambiente, e a aprovação artística segue pendente. Os PNGs originais podem ser baixados no laboratório; quatro atlas 1024×1024 e quatro cascas 512×512 foram fornecidos ao mantenedor em pacote separado.

## V4: diversidade, ipês e materiais

Receitas v4 acrescentam parâmetros opcionais e preservam os caminhos V1–V3. Ipês são presets artísticos ornamentais sobre um novo perfil de ramificação; amarelo, rosa, roxo e branco compartilham o mecanismo, mas têm atlas de flor próprios. Não representam identificação taxonômica exata. Florada reduz drasticamente a folhagem dos ipês e cria uma terceira malha de cards para flores; botão e pós-florada usam densidades próprias. A espécie base das receitas permanece compatível; `ornamental` seleciona o novo perfil. O estágio é independente da estação. Casca V4: albedo, normal tangente e roughness de 1024×1024, ruído periódico, fissuras, musgo e marcas de bétula. A UI permite exportar cada PNG. O vento CPU de V3 também deforma flores. O sistema de pomares está especificado em [POMARES.md](POMARES.md), sem código. Testes adicionados mas não executados no ambiente completo; capturas e aprovação visual pendentes.

### Evidência de protótipo V4

Os módulos de geometria e texturas V4 foram copiados para teste isolado e conferidos por hash de blob (`671627c0120774c28a340d87bba56611c2d61b6a` e `c945ec57baf5c7e3338e6f87625781a207420270`). Compilaram com TypeScript estrito, índices verificados e sem variáveis locais não utilizadas. Foram exercitadas 210 combinações de variantes, estágios, seeds, LODs e formatos, verificando determinismo, valores finitos, índices, pose de repouso e casos extremos. O laboratório HTML separado foi exercitado no Chromium em modo Canvas: ipê-amarelo e rosa, copa nua e arbusto florido, sem erros JavaScript. O renderizador independente não aplica normal/roughness e não representa a aparência final PBR. As texturas foram geradas com o código V4 e fornecidas ao mantenedor como prancha visual. A captura mostra clusters repetitivos e tronco ainda simplificado; não há aprovação artística. Build, testes completos e WebGL Three.js permanecem pendentes por falta de dependências/rede. O modelo de receitas foi reproduzido isoladamente para os testes, não é evidência de compilação do repositório completo.

## Revisão artística após V4

O mantenedor apontou que a copa floral ainda parece plana. O diagnóstico de código e a proposta de três experimentos estão em [FLORES_VOLUMETRICAS.md](FLORES_VOLUMETRICAS.md). A [pesquisa consolidada](PESQUISA_VEGETACAO.md) guarda as recomendações anteriores e o catálogo de espécies. Esta revisão é documental; não declara V5 implementada nem aprova a V4.

## V5: flores individuais e cachos 3D

A unidade floral agora é uma âncora 3D com ID estável, direção, diâmetro, abertura, comprimento, rotação, cor e estado de botão. `vegetation-v5.ts` reutiliza a madeira e folhas da V4 por observador opcional de âncoras, sem modificar a saída de chamadas V4 normais. Gera modos cards (textura de flor única frontal/lateral/botão, planos curvos), corolla (superfície tubular de cinco lobos, cor por vértice) e hybrid (mistura seedada no LOD0; cards nos LODs 1/2). Os modos mantêm as mesmas posições. Pedicelos conectam flores aos terminais em todos os LODs. A textura de cacho V4 fica disponível em V4, e bake de clusters continua planejado. Os controles V5 separam tamanho da flor de raio, profundidade e contagem do cacho. A geometria é consolidada por material, não instanciada; o vento CPU anterior é reaproveitado. Textura própria para corolas e translucidez avançada, bake de cachos, GLB e revisão artística continuam pendentes. Testes adicionados.

Após inspeção da primeira prévia V5, o preset de ipê foi ajustado para cachos compactos (raio 0,18 m, profundidade relativa 0,65) e flores de diâmetro nominal 0,17 m antes do multiplicador e variação. Trata-se de estilização, não escala botânica de referência. Corolas próximas usam 20 segmentos angulares e 4 anéis de faces; cards recebem normais de superfície curvada, e LOD1/2 usam planos mais simples.

### Evidência V5 (núcleo e prévia)

Compilação isolada com TypeScript estrito, noUncheckedIndexedAccess, noUnusedLocals e noUnusedParameters; módulos de geometria V4/V5 e atlas floral conferidos por hash de blob (V4 3f1e42a52992805532f5e3c82e21ff1b31b8f175, V5 3b7a33516353132761343a8cf57f839ce6af7c4f, atlas 1873dc10332eff1d7abfce44146f608ea16b5552). Modelo de receitas reproduzido localmente para o ensaio, sem evidência de build integral. Foram verificadas 147 gerações: 9 comparações de modo/LOD, 120 combinações de quatro ipês, cinco estágios, três LODs e duas seeds, 18 extremos de forma/modo/LOD. Conferidos valores finitos, normais unitárias, índices, ausência de triângulos degenerados, contagem e posições idênticas entre modos no mesmo LOD e retorno à pose de repouso do vento. Prévia independente executada no Chromium Canvas: modos híbrido, corola e cards, aproximação do cacho, mudança de LOD e movimento de vértices pelo vento sem erros JS observados. WebGL não disponível no ambiente. Nenhum frame time do renderer Three.js foi medido.

Preset ipê-amarelo, seed PC-OAK-001, parâmetros do laboratório (altura nominal 6,2 m, densidade floral 1, diâmetro 0,17 m, multiplicador 1,2, raio do cacho 0,18 m, profundidade 0,65):

| LOD | Flores | Cachos | Cards: triângulos | Corolas: triângulos | Híbrido: triângulos |
|---|---:|---:|---:|---:|---:|
| 0 | 984 | 123 | 44.464 | 181.200 | 88.916 |
| 1 | 312 | 52 | 7.644 | 24.912 | 7.644 |
| 2 | 120 | 40 | 2.668 | 9.518 | 2.668 |

Híbrido LOD0: 318 corolas reais e 666 flores em cards, cinco malhas agrupadas. Os modos corola/cards são comparadores, não orçamentos recomendados para florestas. O híbrido LOD0 ultrapassa os alvos originais; LOD1/2 são mais econômicos. As capturas da prévia mostram corolas reconhecíveis com volume, mas copa ainda aberta e madeira simplificada, além de limitações de sombreamento Canvas. Não há aprovação artística. Instancing, bake de clusters, textura e translucidez de corolas e PBR real são próximos experimentos. Build npm e suíte integral pendentes por ausência de rede/dependências. A prévia HTML e os PNGs foram entregues separadamente, não hospedados.

## V6: bake geométrico de flores e cachos

A V6 usa três protótipos seedados de cachos: cada protótipo contém corolas e pedicelos reais e tem três projeções ortográficas. As mesmas posições são transformadas no espaço da árvore para os modos reais/individuais ou substituídas por cards centrados no volume original. O atlas 4×4 contém 13 células ocupadas (9 de cachos e 4 de flores únicas frontal A/B, perfil e botão). `flower-bake-v6.ts` rasteriza triângulos com teste de profundidade, interpola cor e normal, grava albedo sRGB, normal de vista e depth linear normalizado por célula. RGB é dilatado 4 pixels dentro de cada célula sem mudar alpha; DataTexture preserva esses dados, enquanto PNG Canvas pode descartar RGB transparente. A V6 híbrida usa 15% de corolas por padrão no LOD0 e clouds de 3/2 cards por cacho no LOD1/2. O modo baked permite comparação em qualquer LOD. Variantes de cacho são reutilizadas para viabilizar bake; não são todas únicas. Normal map usado no Three.js; depth apenas exportado, sem paralaxe ou shader de profundidade. Vento CPU em campo compartilhado; cards baked deformam como grupo, sem flutter independente de cada flor. Os LODs ainda usam a ramificação V4, sem correspondência exata entre todos os níveis. Testes adicionados. Nenhuma aprovação artística declarada.

### Verificação isolada da V6 e métricas

Os dois novos módulos TypeScript foram compilados isoladamente com strict, noUncheckedIndexedAccess, noUnusedLocals e noUnusedParameters; os blobs locais coincidem com os da branch (geometria 3a3d0f6292a47738b3bc590bea503d7e85349cb5, rasterizador 68fd964aa8ea850ecb7f0790254fc3bc438e9f7b). Dependências V4/V5 foram reaproveitadas da prévia anterior e adaptadas às novas assinaturas; declarações locais de tipos foram usadas. Isso não é um build integral. 144 gerações exercitadas (12 comparações de modo/LOD, 120 combinações de ipês/estágios/seeds/LOD, 12 arbustos/modos/LOD): posições e normais finitas, normais unitárias, índices, UVs, contagem de pesos e âncoras iguais entre modos no mesmo LOD. Todas as 13 células do bake têm cobertura; alpha coincide nos três mapas e o resultado é determinístico. Chromium executou HTML independente em Canvas, incluindo foco no cacho, LOD, modo, movimento pelo vento e retorno exato à pose original; não houve erro JS nos cenários testados. WebGL indisponível e registry npm sem resolução DNS neste ambiente. Não há execução de npm test/build nem métricas FPS/GPU do editor Three.js.

Preset de comparação, seed PC-OAK-001, ipê-amarelo, altura nominal 6,2 m, 10 flores por cacho, diâmetro 0,17 m, multiplicador 1,2, raio 0,20 m, profundidade 0,85, fração de corolas 0,15, demais parâmetros conforme preset do laboratório:

| LOD | Flores lógicas | Cachos | Cards individuais | Corolas reais | Híbrido | Baked |
|---|---:|---:|---:|---:|---:|---:|---:|
| 0 | 1.280 | 128 | 53.384 | 309.108 | 88.440 | 14.576 |
| 1 | 480 | 48 | 9.944 | 41.396 | 3.634 | 3.634 |
| 2 | 370 | 37 | 5.668 | 30.578 | 1.376 | 1.376 |

Valores em triângulos totais. Híbrido LOD0 contém 176 corolas; modo baked LOD0 tem três malhas e 128 cachos. A redução de triângulos não é medição de velocidade; avaliar overdraw. O botão de florada cheia aplica um preset mais denso, 16 flores por cacho e modo baked, com parâmetros independentes. Para seed PC-OAK-001, a configuração ensaiada gerou 2.160 flores lógicas, 135 cachos e 15.506 triângulos. As capturas Canvas mostram copa mais preenchida, mas ainda com bordas de cards, galhos/raízes simplificados e acabamento insuficiente. Não aprovado artisticamente. O bake usa corolas com 40 segmentos e 8 anéis de faces, garganta fechada e pigmentação leve; corolas próximas usam menos segmentos para economizar. Depth não altera silhueta/paralaxe nesta entrega. Sem GLB, instancing, novo gerador de casca ou pomares. A prévia HTML e PNGs foram entregues separadamente, não hospedados.

## V7: estrutura lenhosa e casca

O sweep em `wood-v7.ts` integra contrafortes à superfície radial da base por lóbulos que decaem em altura; anéis mais densos resolvem essa região. É uma única superfície de tronco com raízes estilizadas, não união volumétrica de todos os galhos. Normais vêm de diferenças entre anéis e vizinhança angular periódica. UV longitudinal por comprimento e repetição circunferencial inteira (evita salto no wrap); há aproximação de escala em ramos muito finos. Os raios de ramos filhos são limitados pelo raio estimado do pai, não constituem solução completa de pipe model. A V7 encurta o eixo de ipê/carvalho, varia extensão, elevação e curvatura dos galhos, preserva alguns slots comuns entre LODs e mantém o bake V6. O novo `bark-v7.ts` combina células de Voronoi periódicas deformadas, fissuras, granulação, pigmento por placa, musgo e líquens, com normal e roughness coerentes e height separado. Albedo não contém luz direcional fixa. Cinco perfis de material (carvalho, salgueiro, bordo, bétula, ipê), sete novos controles, cache de mapas por aparência e inspeção da base. O height é exportável; ainda não é displacement. Folhas, flores, vento CPU e OBJ estático preservados. Testes adicionados; aprovação visual, build integral, GLB, união das bifurcações e pomar continuam pendentes.

### Evidência isolada V7

Os arquivos novos de sweep e casca foram compilados com TypeScript strict, noUncheckedIndexedAccess, noUnusedLocals e noUnusedParameters. Blobs locais idênticos aos publicados: wood-v7.ts 615dfb121cda287a37608e6ed7ef6cb61b8e8ebe; bark-v7.ts 90e600dea9bdecc011ab31eb0ee99a2e516897a5. A integração foi exercitada em uma cópia local das dependências JS da V6 adaptada às mudanças do repositório; não é compilação integral da branch. Foram verificados 54 casos (4 espécies × 3 LODs × 2 seeds × 2 exposições radiais = 48, mais 6 comparações do ipê V6/V7), com posições/normais/UVs finitos, normais unitárias, índices, áreas não degeneradas e determinismo nos 48 casos. Teste isolado de base: raio máximo 0,5513 m sem contrafortes e 1,0140 m com exposição máxima, mantendo a contagem de índices e coincidência exata de posições/normais na costura angular. Mapas de 5 perfis foram gerados em 128² para testes de determinismo e resposta a fissuras e 1024² para inspeção, incluindo correção da intensidade dos lenticelos da bétula.

Preset de florada cheia, seed PC-OAK-001, altura nominal 6,2 m, raio 0,28 m, exposição 0,65, 16 flores por cacho, modo baked, demais parâmetros de referência:

| LOD | V6 triângulos | V7 triângulos | V7 flores lógicas | V7 cachos |
|---|---:|---:|---:|---:|
| 0 | 15.506 | 23.244 | 2.144 | 134 |
| 1 | 3.868 | 4.446 | 816 | 51 |
| 2 | 1.476 | 1.916 | 624 | 39 |

A V7 investe mais geometria na madeira (22.416 triângulos do LOD0 deste preset); os cachos continuam econômicos. Sem medição de FPS/GPU. O HTML independente entregue ao mantenedor alterna V6/V7, permite focar a base, usa UVs repetidos e sombreamento aproximado dos mapas; o Chromium local renderizou Canvas, testou os controles de versão, florada cheia, foco, espécie, vento e retorno à pose de repouso sem erros JS observados. Linhas de AA entre triângulos do Canvas foram reduzidas por sobreposição de recortes; podem restar artefatos, não equivalem a costuras da malha. Prancha dos mapas e capturas fornecidas separadamente, sem hospedagem. Não houve acesso ao GitHub/registry por DNS no ambiente local; npm test, npm run build, PBR Three.js e exportação integral seguem pendentes. O resultado ainda mostra contrafortes baixos com aparência de base alargada, fissuras celulares repetitivas e copa pouco preenchida em regiões. Sem aprovação artística. Próxima prioridade: raízes alongadas integradas, união suave das bifurcações, casca menos celular e distribuição de copa por envelope de espécie, antes de ampliar catálogo.

## V8–V10: fusão, copa e acabamento

- V8: `wood-v8.ts` aproxima curvas cúbicas por segmentos com raios interpolados e compõe seus campos por smooth min; surface nets extrai superfície em grade limitada (48–112 no LOD0, reduzida no LOD1). Tronco, raízes e ramos primários entram no campo; raízes têm curvas alongadas e algumas bifurcações. O campo é limitado pelo plano do solo. Galhos finos continuam sweeps; espessura mínima depende da grade. UVs por projeção dominante, com transições de chart. Não equivale a malha única manifold de toda a árvore.
- V9: envelope depende do perfil e da forma de copa; lobos azimutais e profundidade alteram ramos reais. Preenchimento acrescenta raminhos com IDs seedados e âncoras; espaçamento rejeita cachos demasiado próximos. Modo floral não altera âncoras no mesmo LOD. Não é Space Colonization completo.
- V10: modifica o gerador PBR somente nessa versão, com fibras anisotrópicas, deformação e máscara de intemperismo; adiciona contribuição de luz traseira via onBeforeCompile no MeshStandardMaterial. É aproximação artística não física, sem transmissão de sombras e sem SSS. Height continua exportável sem displacement. O vento continua CPU. Os quatro modos florais continuam disponíveis.
- Os onze controles são validados por versão. Novas receitas usam V10. Testes automatizados foram adicionados, mas precisam de execução integral; não há aprovação artística nem prova de renderização WebGL nesta etapa. Pomares, GLB, vento GPU e integração total ao catálogo permanecem planejados.

Após revisão das primeiras capturas, alongamos as raízes em exposições intermediárias, conectamos as bifurcações radiculares à curva de origem e introduzimos UV cilíndrica com costura local no trecho baixo do tronco. O restante conserva projeção dominante; transições ainda podem existir.

### Verificação isolada V8–V10

Compilação strict, noUncheckedIndexedAccess, noUnusedLocals e noUnusedParameters dos módulos wood-v8.ts, bark-v7.ts e vegetation-v6.ts; hashes dos blobs locais coincidentes com a branch: 38d61adf375735048f861913766100bcf68de0dc, 3f7b03a82cc347a7f95f008a87826b817def23cd, 5afb973eff29cd4d958d979c4acd30da9bb640da. O ensaio integrado reaproveita JS V7 local com adaptações correspondentes da ramificação e declarações de tipos locais, portanto não comprova build integral. 48 gerações verificadas (12 comparações V7–V10/LOD de ipê e 36 de quatro espécies em V8–V10/LOD), posições/normais/UVs finitos, índices e contagem de atributos; também determinismo, âncoras estáveis entre baked e corola, resposta/determinismo da casca e plano do solo em caso isolado. A prévia HTML V6–V10 executada em Chromium Canvas mostrou troca de versões, foco de tronco, preset de florada, vento e retorno à pose estática, sem erros JS observados. A prévia não executa o shader Three.js de transmissão. npm/build e WebGL não verificados: DNS do terminal não resolve GitHub, dependências indisponíveis.

Durante a revisão visual alongamos as raízes e ajustamos UV cilíndrica no trecho baixo. A primeira versão apresentava pontas isoladas; raio mínimo de 1,05 células e filtragem de componentes negativos desconectados em árvores corrigiram o defeito observado. Não comprova manifold geral; resolução de grade ainda limita detalhes e pode engrossar pontas. UVs de transição e casca repetitiva requerem refinamento. Capturas finais ainda exibem raízes angulares, padrões repetidos e lacunas na copa. Não há aprovação artística.

Comparação geométrica isolada, ipê-amarelo PC-OAK-001, altura 6,2 m, raio 0,28 m, exposição 0,65, modo baked, 16 flores por cacho, florada cheia, demais parâmetros do ensaio V7:

| Versão | LOD0 | LOD1 | LOD2 | Flores lógicas LOD0 |
|---|---:|---:|---:|---:|
| V7 | 23.244 | 4.446 | 1.916 | 2.144 |
| V8 | 29.108 | 9.850 | 1.916 | 2.144 |
| V9 | 29.578 | 10.354 | 1.916 | 2.384 |
| V10 | 29.578 | 10.354 | 1.916 | 2.384 |

O preset da prévia tem exposição 0,30, por isso registra 29.194 triângulos e 2.384 flores. Não é benchmark de velocidade. V10 muda aparência, não geometria. Próximo passo: aprovação artística e build/WebGL antes de novos geradores, testar união adaptativa, UVs de junção, detalhe de casca e LOD1 menos pesado. Pomares não implementados.

## Nature Studio: UI, arbustos e cartoon

A UI foi reorganizada no stack TypeScript/CSS existente, com abas acessíveis reaproveitando o binding do inspetor principal. A separação de arbustos é por contrato, rota e geometria; o adaptador de buffers e o viewport são compartilhados. Receitas legadas de arbusto não são migradas automaticamente. Cartoon Cozy de árvores V10 utiliza volumes lobados e folhas/pétalas geométricas com cores de vértice, não troca de shader da V10 original. Os modelos são protótipos originais, não cópias de jogos. Os controles técnicos de casca, fusão e atlas não se aplicam ao novo estilo. OBJ estático não garante cores/materiais. Não há aprovação visual, build integral ou hospedagem nesta entrega.

A primeira inspeção da prévia Canvas mostrou copas esféricas pouco recobertas e arbustos com hastes longas aparentes. A revisão aumenta a amostragem da copa, gera folhas com três seções, ancora folhas e flores na superfície lobada e baixa o centro das copas dos arbustos.

### Verificação isolada Nature Studio

Os quatro módulos novos de domínio/geometria foram compilados localmente com TypeScript strict, noUncheckedIndexedAccess, noUnusedLocals e noUnusedParameters, usando declarações locais dos contratos compartilhados e JS seed/wood V7 da prévia anterior. Blobs idênticos à branch: 4c290753abc7ea17841095e7001cc5680254b2f0, bf715f7117ea4829661802d148a6e31650ee8e55, 1d8bb581a283415d59f8603acdaec187c0e4acab, d293339e87499e3481728c65c8355385889503ad. Exercitadas 60 combinações (4 espécies e 4 ipês × 3 LODs, 6 arbustos × 2 estilos × 3 LODs), com determinismo, posições/normais/cores finitas, índices válidos, contagem de atributos e round-trip do contrato de arbustos. A prévia HTML independente foi exercitada no Chromium via conteúdo local: seleção de carvalho, ipê e azaleia, abas, remoção de flores por densidade zero, controles de vento e reflow de 390 px sem overflow horizontal, sem erros JS observados. Capturas da revisão final: carvalho 20.792 triângulos, ipê-amarelo 52.780 e azaleia 17.892 (presets da prévia, LOD0). Aumento de cobertura das folhas elevou o custo; medir e reduzir no LOD0 antes de cenas densas. O render Canvas por triângulo evidencia facetamento; não prova aparência do material Three.js. O arquivo HTML mostra apenas os novos geradores e é separado do editor publicado. DNS do terminal não resolve GitHub; npm test/build e WebGL do aplicativo não executados. Qualidade artística ainda experimental. Pomares não implementados.

### Nature Studio: verificação dos estilos e edição automática

Os sete estilos por categoria estão no editor da branch. A prévia HTML independente foi consolidada com os módulos locais anteriores V2–V10 e as novas rotinas de estilo, sem substituir a V10 por cartoon. Ela não é o build do repositório e não executa Three.js; V1 permanece somente no editor completo. Chromium por conteúdo local: troca dos sete estilos de árvores, dos sete de arbustos, V2–V10, azaleia, atualização por slider Voxel sem clique de aplicação e tela de 390 px sem overflow horizontal, sem erros JavaScript observados nesses cenários. O teste alterou 28 para 40 blocos do mesmo carvalho (12.644 para 28.728 triângulos). Contagens da prévia, seed PC-OAK-001, LOD0: Stylized V10 31.296; Cartoon 20.792; Low Poly 1.340; Hand Painted 17.336; Toon 15.608; Voxel 12.644 (28 blocos); Retro PS1 2.190. São métricas da prévia local, não benchmarks do build. Materiais da prévia são aproximações de iluminação/UV em Canvas, não a execução dos shaders do editor. A fonte de geometria usa os módulos locais já entregues com adaptações; não foi comparada byte a byte com os novos blobs. Registry npm indisponível (EAI_AGAIN) e WebGL indisponível no Chromium local. npm test/build e teste do pipeline Three.js pendentes. Nenhuma aprovação artística. A UI do repositório possui sliders e entrada numérica, debounce de geometria, caminho material-only e preservação de câmera; a latência do motor completo ainda deve ser medida.

### Estado de consolidação em 28/11/2026

Esta atualização é documental, não uma nova execução dos testes. A avaliação isolada e a prévia descritas acima continuam sendo a evidência disponível. A matriz de limitações dos estilos foi consolidada em [CARTOON_E_ARBUSTOS.md](CARTOON_E_ARBUSTOS.md#limitações-atuais-28112026); a fila de aceite NAT-01 a NAT-26 está no [roadmap](../../ROADMAP.md#consolidação-do-nature-studio). Não marcar os geradores como aprovados com base nas capturas Canvas ou contagens de triângulos.

### Pesquisa de arbustos V2

Diagnóstico estático do código e proposta de solução em [PESQUISA_ARBUSTOS.md](PESQUISA_ARBUSTOS.md). Biblioteca de pesquisa [HTML](../pesquisa/index.html). Nenhum novo teste de execução ou aprovação artística; a alteração é documental.

### Buxinho V2 experimental

A primeira entrega e os ensaios da prévia Canvas estão detalhados em [PESQUISA_ARBUSTOS.md](PESQUISA_ARBUSTOS.md#primeira-entrega-experimental-buxinho-v2). Não houve validação integral do editor Three.js.

### Arbustos V3 e sprays

[Pesquisa de arbustos](PESQUISA_ARBUSTOS.md#arbustos-v3-seis-perfis-sete-estilos-e-folhagem-híbrida) registra a matriz isolada e os novos resultados; não é build Three.js nem aceite artístico. [Acervo dos atlas](../pesquisa/sprays.html).

### Acabamento orgânico V3

[Comparação CPU LOD0](../pesquisa/arbustos-closeup.html) e [relatório](PESQUISA_ARBUSTOS.md#v3-acabamento-orgânico-e-refinamento-do-lod0) registram o perfil adaptativo, brotos, folhas, flores e equivalência do modo legado. Não é renderização WebGL.
