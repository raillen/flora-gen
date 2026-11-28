# Flores volumétricas: investigação técnica e proposta V5

[Pesquisa de vegetação](PESQUISA_VEGETACAO.md) · [Entrega V4](ENTREGA_ARVORES.md) · [Roadmap](../../ROADMAP.md)

**Recomendação:** gerar uma flor tridimensional leve com corola tubular de cinco lobos, instanciar essas flores em cachos 3D e criar atlas derivados do próprio modelo para os LODs distantes. Curvar cards é útil, mas não resolve isoladamente a falta de profundidade. Esta é uma especificação, não código entregue.

## 1. Evidência e causa provável

A captura enviada pelo mantenedor da V4 mostra agrupamentos amarelos em placas; algumas regiões parecem fitas alongadas, outras têm repetição de discos florais. Não há prova de defeito específico do WebGL na imagem. No código [vegetation-v4.ts](../../src/generators/vegetation/vegetation-v4.ts), cada card tem 9 vértices/8 triângulos, abaulamento máximo proporcional a 0,09 do comprimento, e UVs de uma célula 2×2. No [atlas](../../src/rendering/vegetation/botanical-textures-v4.ts), cada célula desenha 23 flores. Curvar essa superfície move o cacho inteiro; não gera garganta, tubo, sobreposição ou orientação própria para cada corola. Normais editadas em direção à copa ajudam o sombreamento, mas não corrigem a silhueta de perfil. A prévia Canvas tem limitações adicionais de projeção/interpolação; isolar a questão no renderer Three.js real.

Referência botânica: [Kew, Handroanthus chrysotrichus](https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:109691-1/general-information) e [PlantNET](https://plantnet.rbgsyd.nsw.gov.au/cgi-bin/NSWfl.pl?lvl=sp&name=Handroanthus~chrysotrichus&page=nswfl) descrevem a corola amarela tubular/funil com cinco lobos expandidos, garganta e veios. Usar como referência para um preset de ipê-amarelo, sem generalizar medidas ou morfologia para todos os ipês.

## 2. Comparação de técnicas

| Técnica | Profundidade real | Custo/limitações | Quando usar |
|---|---|---|---|
| Billboard esférico/cilíndrico | Não | 2 tris; pode virar junto da câmera e perder orientação botânica | Distância, impostor |
| Crossed cards (X/Y/estrela) | Parcial | 4–6 tris planos; bordas em vista tangencial, interseção visível | Cacho distante, arbusto |
| Fold/curl/twist | Superfície 3D | 8–32 tris; imagem inteira se deforma | Folhas, brácteas, grupos pequenos |
| Cutout mesh | Depende da forma | Contorno triangulado, menos área transparente | Todos os cards |
| Displacement/height de card | Superfície 3D | Requer vértices e altura coerente; distorção se exagerado | Detalhes baixos, não corola inteira |
| Curved layered cards | Parcial | Várias camadas deslocadas; cuidado com overdraw e z-fighting | Cachos médios |
| Billboard cloud | Volume por distribuição espacial | Mais planos, memória/overdraw; erro em close | LOD1/2 |
| Corola paramétrica | Sim | 60–150 tris iniciais/ flor, instancing | LOD0, referência artística |
| Pétalas individuais curvadas | Sim | Mais vértices; pétalas dobram/torcem independentemente | Rosa, magnólia, cerejeira |
| Normal/AO/thickness map | Não | Apenas iluminação, não modifica contorno | Complemento |
| Parallax/relief mapping | Aparente | Amostras extras, falha em ângulo rasante, recorte e sombras | Experimento, baixa prioridade |
| Impostor multivista com depth | Aparente | Bake, shader e atlas; erro de paralaxe | LOD distante |

SpeedTree documenta fold, curl, twist, altura e cutout; a documentação diferencia meshes e cards orientados à câmera. Billboard cloud de Decoret et al. aproxima modelos por planos texturizados distribuídos. Simplygon aplica clouds dentro do volume vegetal e recomenda redução de malha para LODs próximos. Essas fontes não prescrevem os números de triângulos acima: são metas iniciais do PolyCraft.

## 3. Dobra de cards: experimento A

![Técnicas de volume](diagramas/flores-volume.svg)

Gerar grade com 3×3 ou 4×4 vértices (8 ou 18 triângulos) e pivot no centro da borda inferior. Usar malha com recorte próximo à máscara, evitar polígonos fora do conteúdo. No referencial local, u = -1..1 transversal, v = 0..1 longitudinal. Exemplo conceitual:

```text
x = u * width(v)/2
y = length * v
z = length * (fold * abs(u) * sin(pi*v)
              + curl * v*v
              + cup * (1-u*u) * sin(pi*v))
theta = twist * v
rotacionar (x,z) por theta em torno do eixo longitudinal
```

Fold é dobra longitudinal, curl curvatura do eixo, cup concavidade e twist torção. Para a base v=0, z=0; preservar âncora. Limites iniciais: fold/cup 0–0,25 da escala, curl ±0,35, twist ±35°. Variar por sub-seed. Normal geométrica por derivadas/recompute e mistura com normal de cacho, não usar 85% radial cegamente em flores. UVs preservam mapeamento da textura; curvatura forte estica a imagem. Modo cross card: duas ou três malhas com rotação relativa de 60–90°, orientações não idênticas à câmera. Evitar três cópias grandes da mesma célula. Aplicar primeiro a 1–5 flores por card em vez de 23. Usar alphaTest e depthWrite. Comparar flat/curl/fold/twist de frente e perfil com câmera fixa.

Billboarding parcial: calcular quaternion que aproxima a orientação do plano à câmera e limitar ângulo a 20–35° como parâmetro de teste. Manter eixo/pivô e usar suavização temporal. Não girar toda a copa, nem girar corolas 3D a cada movimento da câmera. Se usar fade de planos rasantes, dither controlado por abs(dot(normalGeométrica, viewDir)); não usar a normal editada para esse teste. Garantir sombras coerentes e não prometer exportação desse comportamento em GLB.

## 4. Corola de ipê: experimento B (recomendado para close)

Criar uma superfície paramétrica em torno do eixo longitudinal. O tubo inferior cresce e abre em cinco lobos. Garganta tem profundidade física e coloração própria. Exemplo inicial (não código executável):

```text
t = 0..1; a = 0..2*pi
baseRadius(t) = interpolar perfil [0.18, 0.26, 0.42, 0.95] * R
rim = smoothstep(0.68, 1, t)
r(t,a) = baseRadius(t) * (1 + lobeDepth * rim * cos(5*a + phase))
z(t,a) = H*t + rim * (ruffle*cos(5*a+phase) + edgeNoise)
position = (r*cos(a), r*sin(a), z)
uv = (a/(2*pi), t)
```

Usar 12–16 segmentos angulares com cinco lobos melhor amostrados (20 segmentos para referência próxima), 4–5 anéis, total 72–160 triângulos para superfície externa antes de interior/cálice. Duplicar costura UV sem criar descontinuidade de normais. Malha aberta, DoubleSide; se o close exigir parede interna real, gerar segunda superfície fina com winding invertido, ligar borda e medir o custo. Cálice curto, pedicelo e garganta escura por textura ou cor de vértice; evitar um disco plano tampando a abertura. Aplicar ondulação pequena da borda e variação de abertura. Pétalas individualizadas são alternativa para cerejeira/magnólia/rosa: superfície por largura variável e espinha curva, cup/curl/fold/twist e número de pétalas. Para ipê, preferir corola fundida à base, não cinco discos desconectados.

Parâmetros sugeridos: flowerModel (card/corolla/hybrid), bloomOpening, tubeLength, throatRadius, rimRadius, lobeCount (5 por ipê), lobeDepth, edgeRuffle, petalCurl, petalTwist, thickness, flowerScale, flowerDensity, flowerPalette, throatColor, budRatio, clusterSize, clusterDepth, clusterSpread, clusterOrientation, flowerLOD, translucency e flexibilidade. Parâmetros físicos/artísticos em intervalos validados; manter receitas antigas. Para V5, começar com um preset de corola e controles essenciais, sem implementar tudo de uma vez.

## 5. Cacho com profundidade: experimento C

O sistema atual usa um grupo de 23 flores por textura. Substituir a unidade principal por uma inflorescência com âncoras de pedicelos em 3D. Cada cacho contém 6–18 posições em envelope irregular (hipótese artística), 2–4 níveis de profundidade, e um pequeno eixo ramificado real. Distribuir por esfera/hemisfério elipsoidal com baixa discrepância e jitter seedado; afastar flores por distância mínima proporcional ao raio, sem grade. Conectar pedicelos a pontos do eixo; orientar a corola para fora e cima com perturbação angular de 15–45°, nunca todas paralelas. Variação de abertura, escala e tom por flor. Fase botão/flor/murcha usa IDs de âncoras estáveis. Limitar sobreposição, preservar buracos de céu e agrupamentos grandes/pequenos. Em ipê, concentrar floração nos terminais e deixar partes de ramos visíveis. Calibrar escala física relativa à árvore; evitar flores de dezenas de centímetros por causa de um card gigante.

Instanciar poucas malhas de corola (aberta, semiaberta, botão; pequenas variações de perfil) por material compartilhado, com transformações e cores por instância. Atributos de vento por instância, ou versão inicial CPU/batched se necessário; não gerar um Object3D por flor. Para LOD1, bake do cacho próprio em 3–6 vistas ortogonais/oblíquas com albedo+alpha, normal e depth opcional, selecionar cards distribuídos por volume. Para LOD2, reduzir quantidade e usar crossed cards/cutouts. Impostor multivista de cacho ou árvore inteira somente para distância. Bake sem iluminação direcional rígida; considerar AO e thickness. Usar 4–16 variantes de atlas e padding. Preservar o centro/pivot e as âncoras dos cachos entre LODs.

## 6. Materiais e vento

A corola 3D fornece silhueta e paralaxe reais. Mapa normal fornece detalhe fino de nervuras e ondulações, não substitui forma. Albedo deve preservar garganta, gradiente de pigmento e diferença exterior/interior; evitar destaques especulares pintados como luz fixa. Roughness inicial 0,65–0,9, metalness 0, avaliar translucência estilizada com backlight e mapa de espessura. Evitar emissivo alto. Normais de corola geométricas com detalhe normal map; normal de cacho apenas suavemente misturada em cards. Alpha para recorte, não BLEND geral. Mapas data em linear; albedo sRGB. Gerar e dilatar bordas alpha, mipmaps e padding.

Vento: campo de flexão da árvore compartilhado com âncora do pedicelo; rotação pequena da corola em torno da base, oscilação de baixa amplitude das pétalas. Não permitir que flor deslize ou flutue. Shader com mesmo deslocamento no pass de sombra, normal atualizada, bounds conservadores; versão CPU de referência preservada para teste/export pose de repouso. Pausa deve restaurar pose. Para GLB, usar corolas/planos estáticos, materiais padrão e registrar comportamento de vento separadamente. OBJ atual não preserva mapas ou animação sem MTL.

## 7. Matriz de experimento

Mesma seed, estrutura lenhosa, câmera, paleta e luz. Renderizador Three.js real, não apenas Canvas. Usar carvalho V4 como controle da regressão de folhas e ipê-amarelo como referência de florada. Renderizar cacho isolado a 30 cm de distância equivalente, árvore inteira de frente/lado/costas/topo/3⁄4 e órbita de 360°. Comparar iluminação frontal, lateral e traseira, com vento pausado e ativo. Testar fundo claro/escuro para bordas alpha.

| Variante | O que muda | Critério |
|---|---|---|
| A | Cards menores, fold/curl/cross e recorte | Menos fitas e distorção de perfil |
| B | Corolas reais em cacho | Garganta, tubo, contorno e paralaxe reconhecíveis |
| C | Bake de B, cards distribuídos em volume | Silhueta próxima da B à distância, custo menor |
| V4 | Controle sem alteração | Referência para comparação honesta |

Registrar número de flores/cachos, triângulos efetivos (instâncias incluídas), draw calls, GPU ms e CPU ms, overdraw, memória de textura, tempo de geração, capturas reais e vídeo curto da órbita/vento. Hipótese de teste: 150–300 corolas × 80–120 triângulos = 12–36 mil triângulos florais; madeira à parte. Não é orçamento final; adaptar por distância e densidade. Avaliar desempenho em cena com 1, 20 e 100 árvores em hardware declarado. LOD0 inicialmente prioriza aparência; não passar para outros presets sem aprovação visual.

Testes unitários: seed, IDs de âncora, limites, normal finita, UV, índices, área não degenerada, superfície do tubo sem auto-interseção grosseira, botões, fase nua, preservação do esqueleto, pivô e deformação zero. Testar import/export v1–v4, nova receita versionada, GLB quando disponível. Não substituir hash antigo sem justificar. Executar npm test, npm run build e browser WebGL. Validação do Canvas não conta como validação PBR.

## 8. Fontes técnicas e leituras

- [SpeedTree: Leaf Mesh Generator](https://docs.unity.com/en-us/speedtree-modeler/10/leaf-mesh-generator-properties), [Meshes/Cutouts](https://docs.unity.com/en-us/speedtree-modeler/10/meshes), [Card Generator](https://docs.unity.com/en-us/speedtree-modeler/10/card-generator), [Clusters](https://docs.unity.com/en-us/speedtree-modeler/10/clusters). Dobra, curvatura, torção, height, normais, malhas recortadas e clusters.
- [Decoret et al., Billboard Clouds for Extreme Model Simplification, 2003](https://graphics.cs.yale.edu/publications/billboard-clouds-extreme-model-simplification). Planos texturizados para simplificação.
- [Simplygon, How to Optimize Vegetation, 2026](https://developer.microsoft.com/en-us/games/articles/2026/01/how-to-optimize-vegetation-with-simplygon/) e [Impostor modes](https://documentation.simplygon.com/SimplygonSDK_10.4.148.0/overview/concepts/impostor.html). Clouds, flipbook, redução tradicional.
- [Simplygon, Rendering vegetation imposters](https://www.simplygon.com/blog/4bf1787d-6d76-48a7-9111-787d6985005c). Fade angular e variação de normais.
- [GPU Gems 3, Next-Generation SpeedTree Rendering](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-4-next-generation-speedtree-rendering). Sombras de cards e iluminação; artefatos de projeção e aproximações de profundidade.
- [SpeedTree Runtime LOD](https://docs.unity.com/en-us/speedtree-runtime-sdk/10/level-of-detail) e [SideFX Labs Impostor Texture](https://www.sidefx.com/docs/houdini/nodes/out/labs--impostor_texture.html). Transição de LOD e atlas multivista/normal.
- [Inkwell WebGPU Flowers](https://github.com/siliconjungle/inkwell-webgpu-flowers). Exemplo recente de pétalas curvas texturizadas e três faixas de detalhe; WebGPU não é drop-in para r128. Avaliar licença e dependências antes de reutilizar.
- [Procedural Flowers](https://www.ricky.now/projects/procedural-flowers) e [Parametric Flowers](https://github.com/anselm/parametric-flowers). Inspiração de morfologia paramétrica; não importar sem auditoria.
- [Three.js MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html). Normal map altera iluminação, não contorno. Documentação moderna: checar APIs r128.
- [Kew](https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:109691-1/general-information) e [PlantNET](https://plantnet.rbgsyd.nsw.gov.au/cgi-bin/NSWfl.pl?lvl=sp&name=Handroanthus~chrysotrichus&page=nswfl). Morfologia do ipê-amarelo de referência.
- [glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html). Alpha MASK, materiais PBR, doubleSided.

Todas as equações, parâmetros e metas de implementação acima são propostas próprias para o PolyCraft, não transcrição de código de terceiros.

## 9. Decisão e protótipo V5

A unidade de autoria passa a ser uma flor individual; o cacho é uma composição procedural de âncoras e não uma imagem indivisível. A V5 implementa cards de flor única (atlas 2×2 com duas frontais, perfil e botão), corola real e modo híbrido, com pedicelos e parâmetros independentes. A representação não altera as posições dentro do mesmo LOD. Os atlas de galhos V4 continuam disponíveis na receita antiga; bake dos cachos 3D para otimização posterior continua proposto. Nesta primeira entrega as corolas usam cores de vértice e normais geométricas, não textura normal própria; as malhas são agrupadas, não instanciadas, e LODs reduzem amostragem. Custo e aparência devem ser avaliados em Three.js real. Ver [ENTREGA_ARVORES.md](ENTREGA_ARVORES.md).

A inspeção Canvas do primeiro protótipo revelou copa esparsa, pedicelos excessivamente visíveis e bordas facetadas nas corolas. O ajuste inicial compacta os cachos, aumenta a dimensão floral estilizada, amostra 20 segmentos na corola próxima e reduz subdivisões nos cards distantes. A análise visual ainda exige o material e a luz do Three.js; tamanho e espaçamento permanecem independentes. A V5 não é uma versão artisticamente aprovada.

Medições da V5 e limitações do ensaio isolado estão em [ENTREGA_ARVORES.md](ENTREGA_ARVORES.md#evidência-v5-núcleo-e-prévia). Não confundir menor quantidade de chamadas com menor número de triângulos ou custo de overdraw. A prioridade seguinte é calibrar copa/ramificação e validar materiais, depois produzir cachos baked para LOD1/2.

## 10. Protótipo de bake V6

O atlas agora vem de corolas e pedicelos reais, não de desenhos Canvas. Três templates seedados × três projeções e quatro vistas de flores individuais compõem atlas 4×4, com RGBA, normal de vista e profundidade. O modo híbrido combina flores reais e individuais perto e clouds de cachos nos LOD1/2; o modo baked força clouds para comparação. O normal map oferece iluminação local aproximada, depth não é usado no shader. Compare em vista real Three.js, sobretudo transições e planos de perfil, overdraw e silhueta. Ver [ENTREGA_ARVORES.md](ENTREGA_ARVORES.md).

A V6 acrescenta fechamento da garganta e tesselação de bake mais fina, além de um preset opcional de florada cheia. A tabela de medições isoladas e limitações está na entrega V6. A próxima avaliação deve concentrar-se em silhueta e ramificação, madeira/raízes e materiais reais, não apenas em contagem de flores.
