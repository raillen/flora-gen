# Flora Gen

Estúdio no navegador focado exclusivamente em **plantas, flores, verduras, legumes, frutas e flora procedural em 3D**: 31 árvores, 7 arbustos, 7 plantas aquáticas com lagoa animada, 5 flores botânicas, 5 gramíneas, 9 elementos de flora silvestre, 7 modelos dedicados de verduras/legumes/raízes, 6 modelos dedicados de frutas/frutíferas, 6 modelos de lavoura/horta/colheita e 6 pedras/cristais naturais (89 modelos em 10 categorias). Escolha um modelo, ajuste parâmetros (incluindo cor das flores em tempo real nas plantas floridas) e exporte em **GLB**, **OBJ**, **JSON** (receita), **ZIP** (texturas PBR 5-canais) ou **HTML** (apresentação 3D interativa).

Elementos fora do foco botânico e hortícola (paisagens e relevo, edifícios, veículos, infraestrutura, postes, vasos, vias, pisos, cercas, utilitários e mobiliário) ficam fora do escopo atual do produto. O código legado em [src/building](src/building/) permanece apenas como referência técnica e não é carregado pela aplicação.

## Rodar localmente

Use Node.js 20.19 ou superior na série 20, ou Node.js 22.12 ou superior na série 22 em diante. A visualização precisa de um navegador com WebGL.

```sh
npm ci
npm run dev
```

Abra `http://localhost:5177`. A página inicial é o laboratório de árvores. Use `?props=shrubs` para abrir os arbustos. O botão esquerdo orbita, Shift ou o botão direito desloca e a roda aproxima. Em telas de toque, arraste com um dedo para orbitar e use dois dedos para aproximar ou deslocar.

`npm test` roda as regressões de geração, arquitetura, matriz de receitas legadas e formatos de exportação. `npm run build` executa a checagem estrita de tipos (`tsc --noEmit`) e gera o site estático em `dist/`. Use `npm run preview` para verificar esse build pelo navegador. A aplicação carrega Three.js, estilos, fontes e ícones do próprio build.

## Publicação do Flora Gen

O workflow [GitHub Pages](.github/workflows/pages.yml) executa `npm test` e `npm run build` antes de publicar `dist/` a cada push em `main`. A publicação depende da configuração de Pages com origem GitHub Actions.

## Referência técnica de edifícios

Casas e edifícios não fazem parte do produto. O gerador em [src/building](src/building/), o inspetor de edifícios, os presets e os shaders de construção permanecem no repositório apenas como referência de implementação, cobertos por testes de regressão. Nenhuma rota da aplicação os inicia.

## Laboratório de natureza

A página inicial abre as **árvores**. Use o seletor superior ou `?props=<categoria>` para navegar entre todas as **10 categorias** do estúdio (`shrubs`, `aquatic`, `flowers`, `grasses`, `wild-flora`, `vegetables`, `fruits`, `crops`, `rocks`).

- **Árvores (31 modelos)**: 4 frondosas (`Carvalho`, `Salgueiro`, `Bordo`, `Bétula`), 9 ornamentais floridas com **Corolas 3D** botânicas individuais por espécie como visualização inicial padrão (também diferenciadas nos estilos estilizados/`Cartoon Cozy`) e **folhagem botânica específica por espécie** (`Ipê` em trombeta 5-lobada com folhas compostas palmadas, `Jacarandá-mimoso` em sino bilabiado arqueado com frondes bipinadas, `Flamboyant` unguiculado com frondes bipinadas, `Cerejeira` com pétalas chanfradas e folhas serrilhadas acuminadas, `Quaresmeira` e `Manacá-da-serra` em estrela de 5 pétalas com estames falciformes e folhas aveludadas de 3 nervuras longitudinais, `Magnólia` em cálice duplo com folhas obovadas brilhantes, `Paineira` recurvada com folhas palmadas e `Acácia` em pompons dourados com frondes bipinadas verde-prateadas), 5 coníferas (`Pinheiro`, `Abeto`, `Cipreste`, `Araucária`, `Sequoia`), 2 palmeiras (`Palmeira`, `Coqueiro`), 5 especiais/monumentais (`Baobá`, `Figueira` com raízes aéreas, `Eucalipto` com casca descamante, `Jatobá` e `Bonsai` em vaso cerâmico) e 6 frutíferas de pomar com frutos 3D (`Macieira`, `Laranjeira`, `Limoeiro`, `Mangueira`, `Jabuticabeira` cauliflora e `Pessegueiro`), com filtros por família no catálogo e seletor rápido de **Cor das flores** (paletas botânicas + seletor livre + botão `Natural`/`Tricolor`) sincronizado entre as abas `Modelos`, `Copa & Flora` e `Aparência`. Suporta geradores versionados `V1`–`V10`, sete estilos visuais (`PBR Estúdio`, `Cartoon Cozy`, `Low-Poly Facetado`, `Pintado à Mão`, `Toon Fantasia`, `Voxel`, `Retrô PS1`), `LOD0`–`LOD2`, cores botânicas personalizadas, rugosidade/translucidez, vento parametrizado, **Estúdio de Materiais PBR** com 5 canais (`Albedo`, `Normal`, `Roughness`, `AO`, `Height`) e upload de texturas próprias, exportação de todos os materiais em **ZIP**, malha estática GLB/OBJ, receitas JSON importáveis (com compatibilidade retroativa para receitas legadas de ipê) e apresentação HTML interativa.
- **Arbustos (7 modelos)**: `Arredondado`, `Rasteiro`, `Vertical`, `Cerca viva`, `Azaleia`, `Hortênsia` e `Buxinho V2`, com geradores `V1`–`V3`, seletor rápido de **Cor das flores** nos arbustos floridos (`Azaleia` e `Hortênsia`), casca lenhosa PBR nas hastes, folhas nervuradas com translucidez, modo esqueleto, sete estilos visuais, folhagem híbrida nos LODs distantes, **Estúdio de Materiais PBR** e exportação GLB/OBJ/JSON/ZIP/HTML.
- **Aquáticas (7 modelos + Lagoa Interativa — `?props=aquatic`)**: `Vitória-régia` (roseta ampla de múltiplos verticilos com cálice bordô e estaminódios dourados), `Ninfeia` (estrela flutuante de pétalas pontiagudas com 4 sépalas verdes planas), `Lótus` (taça elevada de pétalas côncavas arredondadas em concha com receptáculo de sementes perfurado), `Aguapé` (espiga ereta de flores bilaterais voltadas para fora com tépala dorsal ampliada exibindo a mancha azul-violeta e dourada), `Lentilha-d’água`, `Taboa` e `Pinheirinho-d’água`, com geradores `V1`/`V2`, texturas botânicas originais em `src/assets/aquatic/`, composição de múltiplos exemplares com flutuação sincronizada e arraste direto na viewport, superfície de água procedural animada com reflexos planares, cáusticas subaquáticas, correnteza, vista submersa, 6 shaders sincronizados (`Padrão`, `Toon`, `Comic`, `Argila`, `Blueprint`, `Holograma`), persistência de composição da lagoa em JSON e exportação GLB/OBJ/JSON/HTML.
- **Flora Complementar, Verduras, Frutas, Lavoura e Natureza (44 modelos em 7 categorias)**: `Flores Botânicas (5)` (`Margarida` e `Girassol` com capítulos em filotaxia de Fibonacci 3D, `Tulipa` em cálice arredondado com estames internos, `Rosa` espiral aveludada com folhas compostas pinadas e `Lírio` com pistilo trilobado e anteras transversais, todas com seletor rápido de **Cor das flores** e sombreamento botânico fosco), `Gramíneas (5)` (`Grama de Jardim`, `Capim-Alto`, `Tufo Seco`, `Capim-dos-Pampas`, `Junco / Taboa`), `Flora Silvestre (9)` (`Cogumelos`, `Samambaia`, `Cacto Saguaro` com coroas de flores cerosas em funil no ápice e nos braços, `Tronco Caído`, `Toco com Raízes`, `Vitória-Régia / Lótus` com pétalas côncavas arredondadas, `Trepadeira` com flores de 5 pétalas e miolo dourado, `Galho Caído`, `Folhas Caídas`), `Verduras e Legumes (7)` (`?props=vegetables` — `Tomateiro`, `Milharal / Pé de Milho`, `Brócolis e Couve-flor`, `Berinjela e Pimentão`, `Alface, Couve e Repolho`, `Raízes e Bulbos` e `Vagem e Ervilha`), `Frutas e Frutíferas (6)` (`?props=fruits` — `Videira / Parreira` em latada de madeira com folhas palmadas, gavinhas e cachos cônicos de uvas, `Bananeira` com pseudocaule fibroso, folhas rasgadas pelo vento, pencas de bananas e coração bordô pendente, `Morangueiro` com folhas trifolioladas serrilhadas, estolões, flores brancas e morangos com cálice estrelado, `Melancia e Melão` em rama rasteira com melancia rajada, melão rendilhado dourado e flores amarelas, `Abacaxizeiro` com roseta de folhas em espada, sincarpo em escamas losangulares e coroa foliar, e `Frutíferas Tropicais` reunindo coqueiro-anão, cajueiro com castanha, goiabeira e pitangueira costelada), `Lavoura e Colheita (6)` (`Plantações em Fileira`, `Hortaliças de Horta`, `Frutas de Colheita`, `Abóboras e Morangas`, `Canteiro Cultivado`, `Fardos de Feno`) e `Pedras e Cristais (6)` (`Rocha de Campo`, `Seixos de Jardim`, `Rocha Estratificada`, `Afloramento Musgoso`, `Pedra de Rio`, `Cristais e Drusas`). Todos compartilham geradores procedurais puros, 7 estilos visuais, LOD 0–2, motor PBR 5-canais (`prop-pbr.ts`), miniaturas 3D reais, histórico Undo/Redo, travas de parâmetro, vento ao vivo para flora e exportação GLB/OBJ/JSON/HTML/ZIP.

Todos os laboratórios seguem um fluxo de estúdio inspirado no PropCraft: canvas em tela cheia com iluminação de estúdio PMREM (`RoomEnvironment`) e 4 cenários selecionáveis (`Claro`, `Escuro`, `Ardósia`, `Ateliê`), histórico **Desfazer/Refazer** (`Ctrl+Z`/`Ctrl+Y`), trava por parâmetro ao usar **Aleatório**, popover unificado de **Shader e Cenário** no topo direito, botão direto para o **Estúdio de Materiais**, modal **Arquivo e Exportação** e inspetor reorganizado em 4 abas. Campos fora dos limites são sinalizados com mensagem inline, aceitam `Enter`/`Esc` e preservam o último modelo 3D válido. No mobile, o HUD compacta em ícones acessíveis, a gaveta abre pela direita e o canvas aceita `setas`, `Shift+setas`, `+`/`-`, `F` e `Home`.

Os detalhes técnicos, métricas isoladas e limitações atuais de cada versão e estilo estão em [Entrega experimental](docs/props/ENTREGA_ARVORES.md), [Cartoon e arbustos](docs/props/CARTOON_E_ARBUSTOS.md), [Pesquisa de arbustos](docs/props/PESQUISA_ARBUSTOS.md) e [Plantas aquáticas](docs/props/AQUATICAS.md). O estado de aprovação e as pendências ficam no [roadmap](ROADMAP.md).

## Onde alterar

| Área | Caminho | Responsabilidade |
| --- | --- | --- |
| Ponto de entrada e estilos globais | [src/main.ts](src/main.ts), [index.html](index.html), [src/styles.css](src/styles.css) | Roteamento entre árvores e arbustos; composição da sessão |
| Domínio e contratos | [src/model](src/model/), [src/model/assets](src/model/assets/) | Parâmetros, presets, histórico Undo/Redo, travas de parâmetro, PRNG determinístico, validação e contratos de receitas |
| Núcleo geométrico e ruído | [src/core](src/core/) | Matemática vetorial, curvas Bézier cúbicas, buffers de malha, alinhamento ao solo e ruído periódico |
| Referência de edifícios | [src/building](src/building/) | Geometria de casas e edifícios, mantida apenas como referência técnica |
| Geração de flora e natureza orgânica | [src/generators/vegetation](src/generators/vegetation/), [src/generators/props](src/generators/props/) | Grafos botânicos, madeira, copas, flores, geradores orgânicos puros (flores botânicas, gramíneas, flora silvestre, verduras/legumes/raízes em `vegetable-generator.ts`, frutas/frutíferas em `fruit-generator.ts`, lavoura/colheita em `crop-generator.ts` e pedras/cristais em `rock-generator.ts`), estilos geométricos e adaptadores Three.js |
| Cena, materiais e renderização | [src/rendering](src/rendering/), [src/rendering/vegetation](src/rendering/vegetation/), [src/rendering/props](src/rendering/props/) | Viewport, câmera, iluminação PMREM e 4 cenários de estúdio, motor PBR 5-canais (`pbr-engine.ts` e `prop-pbr.ts`), overrides customizados (`material-overrides.ts`) e shaders |
| Interface e controles | [src/ui](src/ui/), [src/ui/vegetation](src/ui/vegetation/), [src/ui/props](src/ui/props/) | Inspetor de 4 abas, Estúdio de Materiais PBR (`material-studio.ts`), central de arquivos (`archive-modal.ts`), laboratórios de árvores/arbustos e estúdio orgânico (`prop-lab.ts`) |
| Exportação | [src/export](src/export/) | GLB, OBJ, receita JSON, apresentação HTML autônoma, empacotador ZIP determinístico (`zip.ts`) e downloads |
| Testes automatizados | [tests](tests/) | Regressões geométricas (`nature-props.test.ts`), motor PBR, ZIP, histórico, contratos, determinismo e fronteiras arquiteturais |

### Direção das dependências

1. **`src/model/`** independe do navegador, do Three.js e das demais camadas.
2. **`src/core/`** independe do navegador e do Three.js; fornece primitivas puras compartilhadas.
3. **`src/generators/`** depende apenas de `src/model/` e `src/core/`, usando Three.js para tipos e buffers. Fábricas de textura e material são injetadas; o domínio nunca importa `src/rendering/`, `src/ui/` ou `src/export/`.
4. **`src/rendering/`** e **`src/export/`** consomem `src/model/`, `src/core/` e saídas de `src/generators/`.
5. **`src/ui/`** orquestra DOM, estado de sessão, eventos e chamadas para `rendering`, `generators` e `export`.

O gate [tests/core-architecture.test.ts](tests/core-architecture.test.ts) verifica as dependências de `model`, `core` e `generators`. As demais fronteiras são documentadas, mas ainda não têm cobertura automatizada equivalente.

As espécies, presets e parâmetros dos laboratórios são definidos em [src/model/assets/tree.ts](src/model/assets/tree.ts) e [src/model/assets/shrub.ts](src/model/assets/shrub.ts). As receitas são validadas na importação.

## Documentação

- [AGENTS.md](AGENTS.md) — constituição: normas de código, governança e catálogo de skills locais.
- [ROADMAP.md](ROADMAP.md) — estado: entregas, pendências de consolidação, expansão planejada e módulos realocados.
- [CHANGELOG.md](CHANGELOG.md) — histórico: alterações entregues e decisões de refatoração.
- [Catálogo de expansão procedural](docs/props/README.md) — 138 famílias planejadas de natureza, props, infraestrutura, mobiliário, veículos e ambientes.
- [Biblioteca de pesquisa](docs/pesquisa/index.html) — compilação navegável dos guias técnicos e diagramas.
- [Plano mestre de evolução procedural](docs/pesquisa/relatorio.md) — 92 melhorias `FG-*`, arquitetura botânica, UI, materiais, LOD, exportação e benchmarks; [versão HTML](docs/pesquisa/relatorio.html).

## Prévia autônoma de aquáticas

As plantas aquáticas já estão integradas diretamente no produto principal em `?props=aquatic`. O script [scripts/make-aquatic-preview.ts](scripts/make-aquatic-preview.ts) (`FLORA_STANDALONE=1`) continua disponível para gerar a prévia HTML autônoma em [docs/props/aquaticas.html](docs/props/aquaticas.html).
