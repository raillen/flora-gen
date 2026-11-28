# Flora Gen

Estúdio no navegador para gerar vegetação procedural em 3D: árvores e arbustos. Escolha uma espécie, ajuste parâmetros e exporte em **GLB**, **OBJ**, **JSON** (receita) ou **HTML** (apresentação 3D interativa).

O editor de casas e edifícios está desativado como produto. O código em [src/building](src/building/) permanece como referência técnica e não é carregado pela aplicação.

## Plantas aquáticas (V1/V2 experimental)

Abra `?props=aquatic` ou selecione **Aquáticas** no seletor de categorias. Sete presets, seed, LOD0–2, controles dimensionais, florada, materiais e exportação OBJ/GLB/JSON/HTML. Pivô na linha d’água; a água da prévia não é exportada. Consulte [pesquisa e escopo](docs/props/AQUATICAS.md).

## Rodar localmente

Use Node.js 20.19 ou superior na série 20, ou Node.js 22.12 ou superior na série 22 em diante. A visualização precisa de um navegador com WebGL.

```sh
npm ci
npm run dev
```

Abra `http://localhost:5177`. A página inicial é o laboratório de árvores. Use `?props=shrubs` para abrir os arbustos. O botão esquerdo orbita, Shift ou o botão direito desloca e a roda aproxima. Em telas de toque, arraste com um dedo para orbitar e use dois dedos para aproximar ou deslocar.

`npm test` roda as regressões de geração, arquitetura e formatos de exportação. `npm run build` executa a checagem estrita de tipos (`tsc --noEmit`) e gera o site estático em `dist/`. Use `npm run preview` para verificar esse build pelo navegador. A aplicação carrega Three.js, estilos, fontes e ícones do próprio build.

## Publicação do Flora Gen

O workflow [GitHub Pages](.github/workflows/pages.yml) executa `npm test` e `npm run build` antes de publicar `dist/` a cada push em `main`. A publicação depende da configuração de Pages com origem GitHub Actions.

## Referência técnica de edifícios

Casas e edifícios não fazem parte do produto. O gerador em [src/building](src/building/), o inspetor de edifícios, os presets e os shaders de construção permanecem no repositório apenas como referência de implementação, cobertos por testes de regressão. Nenhuma rota da aplicação os inicia.

## Laboratório de natureza

A página inicial abre as **árvores**. Use `?props=shrubs` para abrir os arbustos.

- **Árvores**: carvalho, salgueiro, bordo, bétula e quatro presets ornamentais de ipê (amarelo, rosa, roxo e branco). Suporta geradores versionados `V1`–`V10`, sete estilos visuais (`Stylized HQ`, `Cartoon Cozy`, `Low Poly Faceted`, `Hand Painted`, `Toon Fantasy`, `Voxel`, `Retro PS1`), `LOD0`–`LOD2`, vento parametrizado, exportação de mapas PNG, malha estática GLB/OBJ, receitas JSON importáveis e apresentação HTML interativa.
- **Arbustos**: seis hábitos (`Arredondado`, `Rasteiro`, `Vertical`, `Cerca viva`, `Azaleia`, `Hortênsia`), geradores `V1`–`V3` (além do `Buxinho V2`), modo esqueleto, sete estilos visuais, folhagem híbrida com sprays baked nos LODs distantes e exportação GLB/OBJ/JSON e apresentação HTML interativa.

Ambos os laboratórios têm abas de inspetor, ferramentas de câmera (aproximar, afastar, reenquadrar, girar), alternância de grade, wireframe e modo noturno, **Restaurar** e **Nova seed**. A interface segue o workspace do PolyCraft: canvas em tela cheia, marca e métricas separadas no topo esquerdo, dropdown de categorias e material/iluminação no topo direito, toolbar de câmera/foco flutuante, ações de exportação/aleatoriedade no canto inferior e inspetor lateral no desktop/tablet ou gaveta vinda da direita no mobile. O menu de ângulos foi removido; cachos, tronco/raízes e esqueleto ficam na toolbar. A cena reutiliza o céu com fog, o environment map, a iluminação de estúdio e a grade do antigo editor PolyCraft. Campos fora dos limites são sinalizados e não regeneram o modelo.

Os detalhes técnicos, métricas isoladas e limitações atuais de cada versão e estilo estão em [Entrega experimental](docs/props/ENTREGA_ARVORES.md), [Cartoon e arbustos](docs/props/CARTOON_E_ARBUSTOS.md) e [Pesquisa de arbustos](docs/props/PESQUISA_ARBUSTOS.md). O estado de aprovação e as pendências ficam no [roadmap](ROADMAP.md).

## Onde alterar

| Área | Caminho | Responsabilidade |
| --- | --- | --- |
| Ponto de entrada e estilos globais | [src/main.ts](src/main.ts), [index.html](index.html), [src/styles.css](src/styles.css) | Roteamento entre árvores e arbustos; composição da sessão |
| Domínio e contratos | [src/model](src/model/), [src/model/assets](src/model/assets/) | Parâmetros, presets, catálogo, PRNG determinístico, validação e contratos de receitas |
| Núcleo geométrico e ruído | [src/core](src/core/) | Matemática vetorial, curvas Bézier cúbicas, buffers de malha, alinhamento ao solo e ruído periódico |
| Referência de edifícios | [src/building](src/building/) | Geometria de casas e edifícios, mantida apenas como referência técnica |
| Geração de vegetação | [src/generators/vegetation](src/generators/vegetation/) | Grafos botânicos, madeira, copas, flores, estilos geométricos, bake de sprays e adaptadores Three.js |
| Cena, materiais e renderização | [src/rendering](src/rendering/), [src/rendering/vegetation](src/rendering/vegetation/) | Viewport, câmera, iluminação, shaders, mapas procedurais PBR/Canvas e materiais |
| Interface e controles | [src/ui](src/ui/), [src/ui/vegetation](src/ui/vegetation/) | Painéis, abas, controles numéricos e laboratórios de árvores e arbustos |
| Exportação | [src/export](src/export/) | GLB, OBJ, receita JSON, apresentação HTML autônoma e downloads |
| Testes automatizados | [tests](tests/) | Regressões geométricas, contratos, determinismo e fronteiras arquiteturais |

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

### Prévia HTML da branch aquática

O workflow `aquatic-ci.yml` gera `aquatic-preview.html` como artefato `flora-gen-aquatic-preview`. A prévia contém o build real do editor e abre localmente, sem servidor. A V2 acrescenta controles botânicos mantendo importação V1.

### Lagoa experimental

A categoria Aquáticas oferece uma superfície de água procedural, com agitação, velocidade, direção, tamanho e transparência ajustáveis na aba Cena / Exportar. O shader da composição fica em Aparência e sincroniza a água e a planta; PBR Studio preserva os materiais originais. Água e materiais de apresentação não integram os arquivos exportados. [Prévia Pages](https://raillen.github.io/flora-gen/preview/aquatic-preview.html).

### Composição da lagoa

Em Modelos, adicione uma cópia, selecione exemplares e altere espécie, seed, posição X/Z, rotação e escala. Até oito exemplares e 600 mil triângulos. Salve/abra a composição em JSON separado; as exportações OBJ/GLB/HTML/receita continuam individuais e no pivô original. Plantas livres flutuantes seguem a altura das ondas; as enraizadas permanecem fixas.

### Edição direta da lagoa

Ative o botão de mão na viewport para entrar em vista superior e selecionar/arrastar um exemplar. Esc cancela o arraste; desative a mão para orbitar. A composição JSON V2 salva água, shader, visibilidade e dia/noite, além das plantas; V1 segue importável. A exportação individual não muda.

### Óptica e dinâmica da lagoa

Em Cena / Exportar: reflexos planares reais, cáusticas procedurais no fundo e nos órgãos submersos, correnteza direcional e deformação orgânica na GPU. Qualidade óptica desligada/leve/equilibrada/alta (0/256/512/1024 px de reflexão, até 15/30/60 atualizações/s). O layout V2 aceita os novos efeitos de forma opcional, mantendo leitura das versões antigas. A geometria exportada não recebe efeitos de cena.
