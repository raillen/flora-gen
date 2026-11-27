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

## Ajustar um modelo

- Em **Modelos**, abra o menu **Categoria** e escolha um modelo pelas miniaturas. As categorias planejadas aparecem como indisponíveis.
- Em **Geometria**, ajuste estrutura, telhado, janelas e sacadas. Em **Aparência**, ajuste materiais, cores e terreno.
- Arraste o controle deslizante ou digite um valor no campo ao lado. Pressione **Enter** para aplicar ou **Esc** para voltar ao último valor aplicado.
- Use **Restaurar** para recuperar os parâmetros do modelo em uso. Salve os parâmetros em **Receita JSON** ou use **Exportar .OBJ** para baixar a malha.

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
