# Nature Studio: direção cartoon e arbustos

## Referências artísticas
- [Animal Crossing: New Horizons](https://animalcrossing.nintendo.com/new-horizons/explore/): silhuetas compactas, folhagem grande, cores alegres, troncos robustos; [arbustos floridos](https://animalcrossingworld.com/guides/new-horizons/all-bush-types-colors-list-seasons-how-to-plant/) como categoria própria.
- [Palia](https://palia.com/news/dev-update-6): formas orgânicas e vegetação em camadas, referência para acabamento estilizado.
- [Wind Waker HD, entrevista Nintendo](https://iwataasks.nintendo.com/interviews/wiiu/wind-waker/0/0/): direção gráfica estilizada e cel shading, referência para o Toon Fantasy experimental.
- [Tiny Glade](https://store.steampowered.com/app/2198150/Tiny_Glade/): consistência visual de vegetação e arquitetura em dioramas.

Não copiar modelos nem texturas dos jogos. O estilo inicial é Cartoon Cozy: madeira arredondada, paleta de cor de vértice, copas lobadas, folhas com curvatura geométrica e pétalas individuais. O estilo anterior continua intacto. Miniaturas de catálogo são diagramas CSS, não renders.

## Interface
Navegação Casas e prédios / Árvores / Arbustos. Inspector de quatro abas: Modelos, Geometria, Aparência, Cena e Exportar. Catálogo visual, seed, estilo, LOD, edição automática, métricas e câmera. O antigo botão Aplicar não é necessário. Reutilizar tipografia, cores índigo e navegação por teclado. Testar telas estreitas e foco.

## Arbustos V1
Contrato independente, sem controles de altura da primeira ramificação, tronco ou espécie de árvore. Presets arredondado, rasteiro, vertical, cerca viva, azaleia e hortênsia; altura, largura, profundidade, hastes, densidade, tamanho de folha, irregularidade, cor e tamanho floral, estágio. Cartoon e Stylized denso compartilham o motor de volumes, mas variam quantidade de folhas e irregularidade. A hortênsia usa agrupamentos de pequenas corolas geométricas; azaleia usa flores de cinco pétalas. São aproximações artísticas, não identificação botânica.

## Próxima validação
Comparar modelos de perto e em cena com edifícios, silhueta e escala, LODs, vento, teclado, exportação/importação. Refinar formas florais por espécie, folhas e madeira; GLB para preservar cores. Pomares permanecem planejados.

Os controles de casca/atlas/união ficam ocultos no Cartoon. Parâmetros da copa, abertura dos ramos, assimetria, densidade e fase afetam o gerador simplificado. O estágio de botão é estilizado por escala e densidade, não por corola fechada. Controles técnicos do estilo anterior ficam em seções recolhíveis. Não há migração automática de arbustos legados.

Refinamento visual inicial: folhas com três seções e nervura central, ancoradas na superfície lobada exata, cobertura maior; arbustos com hastes baixas e folhagem próxima ao solo. A forma ainda é simplificada; não há aprovação artística.

## Estilos e edição automática

| Estilo | Geometria/material | Parâmetros próprios |
|---|---|---|
| Stylized HQ | V1–V10 original, PBR e atlas | parâmetros por versão |
| Stylized denso (arbustos) | gerador independente anterior | parâmetros de arbusto |
| Cartoon Cozy | volumes arredondados, folhas geométricas | detalhe, cobertura |
| Low Poly Faceted | redução de segmentos, normais por triângulo, cores por face | facetas, variação |
| Hand Painted | folhas e formas suaves, textura procedural de pinceladas modulando cores | escala, intensidade |
| Toon Fantasy | formas simplificadas, MeshToonMaterial com gradiente discreto | faixas, saturação |
| Voxel | amostragem de triângulos em grade, cubos e supressão de faces entre células | blocos, tons |
| Retro PS1 | malha reduzida e quantizada, textura nearest, paleta reduzida | resolução, precisão, tons |

A composição reutiliza o motor cartoon/shrub para novos estilos. Não afirmar que cada estilo tem anatomia de espécie inteiramente independente. Voxel é casca de voxels amostrada, não voxelização sólida; vento pode deformar cubos. Retro não implementa ordenação PS1, affine mapping ou jitter temporal. Hand Painted usa pinceladas procedurais originais, sem arte pintada manualmente. Toon não tem contorno adicional. O exportador OBJ é geométrico; GLB segue planejado. A UI mantém estilo e versão separados, valida somente opções pertencentes ao estilo, atualiza a geometria após agrupamento de eventos, altera materiais sem reconstruir a malha quando possível e preserva a câmera ao editar o mesmo modelo. Importação legada permanece suportada no código. Testar em WebGL antes de aprovação.

A prévia unificada inclui V2–V10 Stylized e os seis estilos adicionais, com controles automáticos. V1 continua no aplicativo completo. A evidência da prévia e as limitações estão no [guia de entrega](ENTREGA_ARVORES.md). Sliders complementam os campos numéricos do editor; a versão Stylized selecionada é lembrada ao comparar estilos na sessão. Não aprovar a aparência antes de testar materiais e geometria em WebGL.

## Limitações atuais (28/11/2026)

**Estado: protótipo funcional, sem aprovação artística ou validação integral.** Os sete estilos estão implementados no código das duas categorias, mas ainda não são sete bibliotecas de assets de qualidade comercial. O Stylized HQ de árvores e o Stylized denso de arbustos têm motores diferentes. Os seis estilos adicionais reutilizam a base geométrica cartoon/arbusto com políticas de detalhe, conversões e materiais específicos.

| Estilo | Limitação observada ou conhecida | Evolução necessária |
|---|---|---|
| Stylized HQ | Casca repetitiva, raízes angulares, junções finas ainda intersectantes, lacunas na copa, bordas de cards visíveis. A fusão V8 não garante malha manifold (superfície fechada e consistente) de toda a árvore. | Refinar madeira e UVs, arquitetura por espécie, folhas e flores, validar normais e iluminação traseira. |
| Cartoon Cozy | Massas lobadas ainda parecem esferas sobrepostas; folhas e flores geométricas elevam o custo. Proporções e formas foliares ainda pouco específicas por espécie. | Esculpir massas coesas, troncos característicos, folhas de silhueta própria e paletas artísticas. Simplificar flores e criar LODs coerentes. |
| Low Poly Faceted | Redução de segmentos e facetas não equivale a um modelo de baixa contagem otimizado. Flores ainda podem custar muitos triângulos. | Copas de poucos planos, flores simplificadas por estilo, orçamento de faces e materiais, silhueta preservada. |
| Hand Painted | Textura de modulação por seno/ruído e pinceladas algorítmicas simples, não pintura artística completa; detalhes pouco específicos do material. | Atlas originais por espécie, pinceladas orientadas pela casca e folhas, gradientes e paleta planejada; evitar luz fixa no albedo PBR. |
| Toon Fantasy | Gradiente discreto de iluminação, sem contornos adicionais; identidade geométrica ainda próxima do Cartoon. Shader não validado no editor real. | Formas gráficas distintas, massas claras/escuras, cor e largura de contorno opcionais, teste com luz e sombras reais. |
| Voxel | Amostragem de superfície, não volume sólido. O vento pode deformar cubos; resolução maior eleva o custo rapidamente. | Ocupação consistente, união de faces coplanares (greedy meshing), paleta global e movimento por blocos/grupos sem deformar cubos. |
| Retro PS1 | Textura nearest e quantização estática, sem mapeamento afim de textura, jitter temporal ou ordenação de polígonos; não é emulação do console. | Texturas originais de baixa resolução, redução floral e de geometria, opções de dithering, precisão de vértice e efeitos retrô controláveis. |

### Limitações comuns

- **Arbustos:** seis presets independentes, mas ainda com formas e folhas semelhantes; azaleia e hortênsia são aproximações artísticas. Cerca viva atual é um arbusto alongado, não um sistema de módulos conectáveis. Receitas legadas `form: shrub` não migram automaticamente.
- **Flores e folhas:** quatro modos florais no Stylized; mapas depth e height exportáveis, sem paralaxe ou displacement. Transmissão V10 é uma aproximação artística, não SSS físico nem transmissão de sombras. Estágios cartoon usam escala/densidade em vez de morfologia completa de botão e pós-florada. Não há gerador independente de flores aprovado.
- **Interface:** edição automática por eventos, com debounce de 140 ms na geometria; não garante atualização contínua durante todo arraste nem 60 FPS. Operações pesadas continuam síncronas; medir latência, validar caminho material-only, retenção de parâmetros por estilo/modelo, valores inválidos, câmera, teclado, toque e acessibilidade. Miniaturas são esquemáticas, não renders reais. Rotas de árvores e arbustos compartilham viewport, mas ainda não constituem catálogo unificado de todos os props.
- **Desempenho:** LODs existentes não têm equivalência completa de silhueta/âncoras entre níveis; vento CPU, sem animação hierárquica na GPU. Instancing, redução de overdraw, geração assíncrona e cache geométrico amplo continuam propostas. Contagens de triângulos não são métricas de velocidade.
- **Exportação:** JSON guarda receita e opções de estilo; OBJ estático não garante materiais, cores de vértice, shaders ou vento. PNGs do Stylized são separados. GLB/glTF com materiais, LODs, normal maps e teste de reimportação ainda pendentes. Efeitos customizados precisam de fallback documentado na exportação.
- **Validação:** prévia HTML Canvas independente contém V2–V10 e sete estilos por categoria; V1 está no código do aplicativo completo, não na prévia. A prévia não executa materiais Three.js nem comprova equivalência byte a byte do código atual. `npm test`, `npm run build` e WebGL do aplicativo continuam sem evidência de execução bem-sucedida nesta etapa. Bloqueios anteriores: resolução DNS/registry npm e WebGL indisponível. Não tratar testes isolados, screenshots Canvas ou lista de estilos como aprovação do produto.
- **Escopo:** pomar com crescimento, flor e frutos permanece planejado. Novas famílias só entram após os critérios de qualidade da vegetação essencial; não remover estilos ou receitas antigas durante refinamentos.

As evidências e métricas históricas ficam em [ENTREGA_ARVORES.md](ENTREGA_ARVORES.md). A fila de trabalho e critérios de aceite ficam no [Roadmap](../../ROADMAP.md#consolidação-do-nature-studio).

## Revisão dos arbustos

A inspeção do código confirmou a incoerência de massas opacas e do adaptador Stylized denso → Cartoon. A proposta [Arbustos V2](PESQUISA_ARBUSTOS.md) detalha o novo grafo e as políticas de renderização por estilo; não está implementada.
