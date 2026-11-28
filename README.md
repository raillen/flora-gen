# PolyCraft Studio

Editor no navegador para gerar casas e edifícios modulares em 3D. Escolha um modelo, ajuste as dimensões e exporte a malha em **OBJ** ou a receita em **JSON**.

## Rodar localmente

Use Node.js 20.19 ou superior na série 20, ou Node.js 22.12 ou superior na série 22 em diante. A visualização precisa de um navegador com WebGL.

```sh
npm ci
npm run dev
```

Abra o endereço exibido pelo Vite. Use o botão esquerdo para orbitar, Shift ou botão direito para deslocar e a roda para aproximar. Em telas de toque, arraste com um dedo para orbitar e use dois dedos para aproximar ou deslocar.

`npm test` roda as regressões da geração e dos formatos de exportação. `npm run build` confere os tipos e gera o site estático em `dist/`. Use `npm run preview` para verificar esse build pelo navegador. A aplicação carrega Three.js, estilos, fontes e ícones do próprio build.

## Publicação do Flora Gen

O workflow [GitHub Pages](.github/workflows/pages.yml) executa `npm test` e `npm run build` antes de publicar `dist/` a cada push em `main`. A publicação depende da configuração de Pages com origem GitHub Actions.

## Ajustar um modelo

- Em **Modelos**, abra o menu **Categoria** e escolha um modelo pelas miniaturas. As categorias planejadas aparecem como indisponíveis.
- Em **Geometria**, ajuste estrutura, telhado, janelas e sacadas. Em **Arquitetura**, adicione volumes, acessos e detalhes de fachada e cobertura. Em **Aparência**, ajuste materiais, cores e terreno.
- Arraste o controle deslizante ou digite um valor no campo ao lado. Pressione **Enter** para aplicar ou **Esc** para voltar ao último valor aplicado.
- Use **Restaurar** para recuperar os parâmetros do modelo em uso. Salve os parâmetros em **Receita JSON** ou use **Exportar .OBJ** para baixar a malha.

## Opções de arquitetura

| Seção | Opções |
| --- | --- |
| Volumes e acessos | Anexo lateral como garagem, edícula ou volume secundário. A garagem aceita portão ripado, basculante ou vão aberto. Inclui terraço, balanço do segundo andar, alpendre e escada metálica. |
| Fachada e materiais | Térreo comercial com vitrines, toldo listrado e letreiro. Escolha materiais para o térreo, os andares superiores ou um andar específico. |
| Aberturas avançadas | Janelas salientes e de canto, venezianas externas abertas ou fechadas e portas de correr para sacadas. |
| Cobertura e terraço | Águas-furtadas em telhados de duas ou quatro águas. Pergolado no quintal, em cobertura plana ou sobre o anexo. Caixa d’água, torre de elevador, antenas e letreiro de neon. |

O material de um andar específico tem prioridade sobre o material do grupo. As aberturas se ajustam ao espaço disponível na fachada. O botão de reenquadrar a câmera considera os novos volumes.

A receita JSON registra as opções de arquitetura configuradas, incluindo os revestimentos por andar. O OBJ exporta a geometria das novas peças e dos vãos.

## Onde alterar

| Área | Caminho |
| --- | --- |
| Marcação e estilos | [index.html](index.html), [src/styles.css](src/styles.css), [estilos do painel](src/ui/inspector.css) |
| Estado, parâmetros, presets e variações | [src/model](src/model/) |
| Geometria e montagem procedural | [src/building](src/building/) |
| Cena, câmera, materiais e shaders | [src/rendering](src/rendering/) |
| Controles, exportação e downloads | [src/ui](src/ui/), [src/export](src/export/) |

[src/main.ts](src/main.ts) conecta as partes e mantém o estado da sessão. Uma alteração na interface produz novos parâmetros ou ajustes. A cena gera a malha a partir desses dados. O exportador usa a malha ativa ou os parâmetros da sessão.

O núcleo em [src/model](src/model/) independe do navegador e do Three.js. A geração em [src/building](src/building/) depende dos parâmetros e das primitivas do Three.js. Ela recebe a criação de materiais como entrada. O DOM fica nos controles, na inicialização da cena, nas texturas de Canvas e na entrega de downloads.

As categorias, os nomes e os modelos disponíveis são definidos no [catálogo](src/model/catalog.ts). Use `planned` enquanto a categoria estiver em desenvolvimento. Ao disponibilizá-la, use `available` e informe seus modelos. As miniaturas são capturas do editor. Os arquivos ficam em [src/assets/presets](src/assets/presets/).

## Documentação

- [AGENTS.md](AGENTS.md) contém as normas de implementação e o catálogo de skills locais.
- [ROADMAP.md](ROADMAP.md) registra o estado da refatoração e os próximos pontos de manutenção.
- [CHANGELOG.md](CHANGELOG.md) registra alterações entregues.
- [Catálogo de expansão procedural](docs/props/README.md) reúne 138 famílias planejadas de natureza, props, infraestrutura, mobiliário, veículos e ambientes, com prioridades, instruções, diagramas e referências. A lista de acompanhamento está no roadmap; não representa categorias já disponíveis no editor.

## Laboratório de natureza (experimental)

Na branch `feat/p0-procedural-props`, abra **Laboratório de natureza** na aba Modelos ou acrescente `?props=trees` à URL do editor. O protótipo independente permite gerar carvalho, salgueiro, bordo e bétula com seed, estação, idade, saúde, parâmetros de forma e LOD0–2. Possui vistas fixas, órbita, métricas, exportação OBJ com UV/normais e importação/exportação de receitas JSON v1–v10. Novos assets usam V10; selecione V1–V9 no controle Gerador para reproduzir receitas antigas. V3 permite árvores e arbustos, atlas RGBA original, casca procedural com bump, folhas em planos curvos, normais de copa e vento com intensidade, velocidade, direção e pausa. Os botões Atlas PNG e Casca PNG baixam os materiais; OBJ é estático, sem MTL. A V2 usa troncos com alargamento basal, copas lobadas, folhas geométricas no LOD0 e perfis mais distintos por espécie. O catálogo de edifícios e receitas anteriores permanecem separados. A categoria geral de props continua planejada até validação visual e de exportação; consulte [entrega experimental](docs/props/ENTREGA_ARVORES.md).

### Nature Lab V4 (experimental)

A V4 inclui quatro presets ornamentais de ipê (amarelo, rosa, roxo e branco), estágios de folhagem, botão, florada, pós-florada e copa nua, nove controles numéricos e cinco formatos de copa. Gera albedo, normal e roughness de casca 1024×1024 e atlas de flores original. V1–V3 permanecem disponíveis. Não é uma simulação botânica de espécies individuais; ipês são presets artísticos. Build e avaliação visual pendentes. Pomares continuam planejados em [POMARES.md](docs/props/POMARES.md).

A [pesquisa de vegetação](docs/props/PESQUISA_VEGETACAO.md) reúne perfis de árvores, parâmetros, materiais, vento, LOD e referências. A [proposta de flores volumétricas](docs/props/FLORES_VOLUMETRICAS.md) detalha a próxima avaliação artística (cards curvos, corolas e cachos 3D). São planos, não novas funcionalidades implementadas.

### Nature Lab V5 (experimental)

Flores individuais por atlas RGBA, corolas 3D ou modo híbrido, cachos com âncoras e pedicelos, diâmetro em metros separado do raio/profundidade do cacho, abertura, tubo, ondulação e dobra. O laboratório informa contagem de flores, cachos e corolas. V1–V4 permanecem disponíveis. A V5 usa batching e vento CPU, não instancing nem bake de cachos. Consulte [flores volumétricas](docs/props/FLORES_VOLUMETRICAS.md). Build e aprovação artística pendentes.

### Nature Lab V6 (experimental)

Atlas 4×4 gerado por rasterização ortográfica de corolas reais: três variantes de cacho em três vistas e quatro flores individuais. Albedo RGBA, normal em espaço da vista e profundidade normalizada. O modo híbrido usa corolas e cards individuais no LOD0, cachos baked no LOD1/2. O modo Cachos baked permite comparar o LOD0. A fração de corolas 3D é ajustável; mapas florais PNG estão disponíveis. Normal map aplicado aos cards Three.js; profundidade exportada para pesquisa, sem paralaxe implementada. Vento CPU e exportação OBJ estática preservados. V1–V5 disponíveis; pomares não implementados. Build e aprovação artística pendentes.

Use **Ipê · Florada cheia (baked)** para um preset ornamental mais denso, sem elevar o número de corolas reais. A escala é estilizada. A prévia HTML independente usa sombreamento aproximado de normais, não o PBR do editor.

### Nature Lab V7 (experimental)

Madeira com contrafortes radiais contínuos na base, anéis adaptativos, normais periódicas e UVs por comprimento; galhos com raio limitado pelo pai, torção e perfil de copa irregular. As bifurcações continuam em cascas intersectantes, não em malha fundida. Cascas originais com células deformadas, fissuras, pigmento, líquens e musgo, mapas albedo/normal/roughness/height de 1024². Sete novos parâmetros e botão Tronco e raízes. Height PNG exportável, não desloca geometria. V7 reaproveita bake e vento V6. Pomares continuam planejados. Validação integral e artística pendentes.

O guia de entrega registra as medições isoladas V7 e limitações da prévia. A raiz radial não é uma fusão volumétrica de todos os ramos; o height não é aplicado à geometria.

### Nature Lab V8–V10 (experimental)

V8: união suave de campos de distância amostrados para tronco, raízes alongadas e ramos principais nos LOD0/1, extraída por surface nets; ramos finos continuam sweeps, LOD2 usa madeira V7. V9: envelope por perfil, lobos, profundidade e preenchimento de copa com novos ramos ancorados, além de espaçamento de cachos. V10: fibras e intemperismo na casca, iluminação traseira aproximada em materiais vegetais. Onze novos controles versionados. As versões anteriores permanecem selecionáveis. UVs da superfície implícita usam projeções por face e podem apresentar transições. Não é união manifold validada de toda a árvore. Build, WebGL, qualidade artística e exportação integral precisam de verificação. Pomares seguem planejados.

Resultados dos ensaios isolados V8–V10 e limites da prévia estão no [guia de entrega](docs/props/ENTREGA_ARVORES.md). O raio mínimo volumétrico é dependente da grade; a translucidez do editor não foi validada em WebGL.

### Nature Studio: árvores e arbustos

Acesse `?props=trees` ou `?props=shrubs` pelo editor principal. Inspetor com catálogo, abas Modelos/Geometria/Aparência/Cena e Exportar; miniaturas esquemáticas próprias. Árvores V1–V10 continuam no estilo anterior; V10 aceita `style: cartoon` para o novo gerador de volumes e folhas geométricas. Arbustos têm receita `generatorId: shrub`, V1, seis presets e sete estilos na evolução descrita abaixo; receitas antigas `deciduous-tree` com `form: shrub` permanecem no editor de árvores. OBJ e JSON disponíveis; cartoon usa cores de vértice, não atlas. OBJ não garante preservação dessas cores. Build e aprovação visual pendentes.

O guia [Cartoon e arbustos](docs/props/CARTOON_E_ARBUSTOS.md) registra as referências e decisões. O núcleo dos novos geradores foi verificado isoladamente em 60 combinações; a prévia Canvas separada não substitui a validação do editor Three.js.

### Estilos de vegetação e edição automática

Árvores: Stylized HQ (V1–V10), Cartoon Cozy, Low Poly Faceted, Hand Painted, Toon Fantasy, Voxel e Retro PS1. Arbustos: Stylized denso e os seis estilos estilizados. Cada estilo tem controles próprios; os demais ficam ocultos. A versão técnica de árvores fica recolhida e se aplica ao Stylized HQ. Edição por input/change com agrupamento de 140 ms para geometria; pinceladas, faixas Toon e resolução de textura usam atualização apenas de material quando não há outra alteração. A câmera conserva orientação e enquadramento relativo ao editar o mesmo modelo. Exportação JSON inclui opções do estilo; OBJ não preserva os shaders nem todas as cores. Voxel usa voxelização de superfícies, não preenchimento volumétrico; Retro é estilização, não emulação PS1 completa. Build e aprovação artística pendentes.

Na edição de vegetação, use os sliders ou os campos numéricos. Não há botão Aplicar obrigatório. A prévia independente verificada não é o build do editor; as evidências estão no [guia de entrega](docs/props/ENTREGA_ARVORES.md).

**Estado atual:** protótipo experimental. Consulte as [limitações de cada estilo](docs/props/CARTOON_E_ARBUSTOS.md#limitações-atuais-28112026) e a [fila de consolidação](ROADMAP.md#consolidação-do-nature-studio) antes de ampliar o catálogo. A edição automática não garante atualização contínua ou taxa de quadros; o build real ainda precisa de validação.

### Biblioteca de pesquisa

Abra [docs/pesquisa/index.html](docs/pesquisa/index.html) no navegador após baixar o arquivo ou clonar o projeto. Reúne os guias Markdown, diagramas, fontes e backlog em modo claro. [Pesquisa de arbustos V2](docs/props/PESQUISA_ARBUSTOS.md): grafo multicaules, folhas e flores ancoradas, políticas por estilo. A biblioteca é uma fotografia documental; os Markdown continuam fontes canônicas. Fotografias externas requerem internet. Não houve alteração do motor.

### Buxinho V2 experimental

No editor de arbustos, o Buxinho V2 usa grafo multicaules e folhas curvas ancoradas, sem copa opaca. Sete controles próprios, edição automática, modo esqueleto e material foliar com mapas de nervuras. V1 preservada; demais espécies e estilos continuam V1. Consulte [pesquisa e evidências](docs/props/PESQUISA_ARBUSTOS.md#primeira-entrega-experimental-buxinho-v2). Build/WebGL e aprovação artística pendentes.

### Arbustos V3 e LOD híbrido

O catálogo abre no gerador botânico V3 com seis perfis e sete estilos. Stylized, Hand Painted e Retro oferecem folhagem híbrida: folhas próximas e atlas de galhos a distância. V1/V2 e receitas anteriores preservadas. [Pesquisa e métricas](docs/props/PESQUISA_ARBUSTOS.md#arbustos-v3-seis-perfis-sete-estilos-e-folhagem-híbrida) · [prévia diagnóstica dos atlas](docs/pesquisa/sprays.html). Build/WebGL e aprovação artística pendentes.

### Acabamento orgânico dos arbustos

O V3 oferece perfil original, orgânico adaptativo e orgânico de alto detalhe. Os novos controles de preenchimento inferior e lacunas acrescentam brotos conectados, sem massas opacas. Receitas antigas continuam no perfil original. [Comparação CPU LOD0](docs/pesquisa/arbustos-closeup.html) · [relatório](docs/props/PESQUISA_ARBUSTOS.md#v3-acabamento-orgânico-e-refinamento-do-lod0). Build e WebGL pendentes.
