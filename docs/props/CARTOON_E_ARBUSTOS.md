# Nature Studio: direção cartoon e arbustos

## Referências artísticas
- [Animal Crossing: New Horizons](https://animalcrossing.nintendo.com/new-horizons/explore/): silhuetas compactas, folhagem grande, cores alegres, troncos robustos; [arbustos floridos](https://animalcrossingworld.com/guides/new-horizons/all-bush-types-colors-list-seasons-how-to-plant/) como categoria própria.
- [Palia](https://palia.com/news/dev-update-6): formas orgânicas e vegetação em camadas, referência para acabamento estilizado.
- [Wind Waker HD, entrevista Nintendo](https://iwataasks.nintendo.com/interviews/wiiu/wind-waker/0/0/): direção gráfica estilizada e cel shading, referência para futuro Toon.
- [Tiny Glade](https://store.steampowered.com/app/2198150/Tiny_Glade/): consistência visual de vegetação e arquitetura em dioramas.

Não copiar modelos nem texturas dos jogos. O estilo inicial é Cartoon Cozy: madeira arredondada, paleta de cor de vértice, copas lobadas, folhas com curvatura geométrica e pétalas individuais. O estilo anterior continua intacto. Miniaturas de catálogo são diagramas CSS, não renders.

## Interface
Navegação Casas e prédios / Árvores / Arbustos. Inspector de quatro abas: Modelos, Geometria, Aparência, Cena e Exportar. Catálogo visual, seed, estilo, LOD, botão Aplicar, métricas e câmera. Reutilizar tipografia, cores índigo e navegação por teclado. Testar telas estreitas e foco.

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
