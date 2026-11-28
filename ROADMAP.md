# Roadmap

## Aquáticas (branch experimental)

- AQU-01: sete perfis V1, contrato de receita, malhas por órgão, texturas, UI e exportação.
- AQU-02: validação visual WebGL, testes de exportação e orçamento por espécie.
- AQU-03: nervuras inferiores ramificadas, rizomas, botões e sementes, correnteza e transições de LOD.
- AQU-04: Pistia, Salvinia, sagitária e plantas de aquário; distribuição em manchas e integração ao futuro Hub.

## Entregue

- Separar o protótipo HTML em módulos TypeScript para estado, geração, renderização, controles e exportação.
- Empacotar bibliotecas, fontes, estilos e ícones localmente com Vite.
- Documentar a estrutura e as normas de implementação. Incluir no projeto as skills instaladas que se aplicam à manutenção.
- Acompanhar a compatibilidade dos quatro presets com regressões de geometria e receita.
- Organizar a edição em abas e reunir os modelos em um catálogo com seletor de categorias.
- Adicionar a aba Arquitetura com anexos, balanços, comércio, revestimentos por andar, aberturas, coberturas e acessos externos.

## Estabilização do Flora Gen

- [x] Corrigir a referência a `solid` no gerador de árvores V2, preservando os materiais facetados legados e acrescentando regressão específica.
- [x] Corrigir erros de TypeScript estrito (`shrub-v3.ts`, `boxwood-material.ts`, `shrub-v3-material.ts`, `flower-bake.test.ts`) e validar `npm test` (50/50) e `npm run build` (`tsc --noEmit` + Vite).
- [x] Reorganizar pastas (`src/core/`, `src/rendering/vegetation/`, `src/ui/vegetation/`), extrair núcleo compartilhado, eliminar dependências inversas de `generators/` para `rendering/` e validar fronteiras em `tests/core-architecture.test.ts`.
- [x] Desativar casas e edifícios como produto, abrir o laboratório de árvores na página inicial e manter `src/building/` apenas como referência técnica.
- [x] Renomear o produto para Flora Gen, com favicon SVG, cores de destaque e nomes de arquivos exportados próprios.
- [x] Acrescentar ferramentas de câmera e **Restaurar** aos laboratórios de árvores e arbustos.
- [x] Acrescentar grade, wireframe, modo noturno e sinalização de campos inválidos.
- [x] Alinhar o viewport e o workspace ao do Polycraft: céu com fog, environment map, iluminação de estúdio, grade compartilhada, HUD flutuante, toolbar de câmera, ações inferiores, inspetor lateral no desktop/tablet e gaveta vinda da direita no mobile.
- [x] Separar marca e métricas no topo esquerdo, trocar a navegação de categorias por dropdown e remover o menu de ângulos; focos de cacho/tronco e esqueleto permanecem na toolbar.
- [x] Exportar árvores e arbustos em GLB, OBJ, JSON (receita) e HTML com visualizador 3D autônomo.
- [x] Recuperar o viewport após perda de contexto WebGL e exibir o tempo de geração no status.
- [x] Validar árvores e arbustos em navegador real com WebGL, incluindo navegação, câmera, restauração e console sem erros.
- [ ] Aprovar a publicação pelo workflow de Pages.

## Plano mestre de evolução procedural

O [relatório mestre](docs/pesquisa/relatorio.md) e sua [versão HTML](docs/pesquisa/relatorio.html) consolidam 92 melhorias `FG-*`, arquitetura botânica, UI, materiais, LOD, exportação e benchmarks. Ele é pesquisa e direção; o status real permanece neste roadmap.

Próximos bounded checks, em ordem:

- **P0 — FG-003/FG-004/FG-008**: matriz de receitas legadas, baseline visual com cinco espécies e thumbnails reais 16:9.
- **P0 — FG-009/FG-010/FG-011**: Enter/Esc e sliders padronizados, erro preservando o modelo, regressões mobile/acessibilidade a 320 px.
- **P0 — FG-013**: aprovação artística dos sete estilos por categoria.
- **P1 — FG-014/FG-015/FG-016/FG-017**: schema/migrações, sub-seeds, `PlantGraph` e adapters dos geradores legados.
- **P1 — FG-039/FG-056**: paletas sem rebuild estrutural e instrumentação p50/p95 por estágio.
- **P1 — FG-066**: GLB passa no validador, reimporta no Three.js/Blender e preserva materiais, texturas, bounds e pivô.

Decisão atual de interface: o menu de ângulos foi removido por solicitação de produto, embora o relatório ainda liste vistas no HUD. A navegação de vegetação usa dropdown; o inspetor mobile é gaveta lateral direita.

## Módulos realocados (Delete-Zone)

Não recriar arquivos de vegetação na raiz de `src/rendering/` ou `src/ui/`, nem importar `rendering/` dentro de `src/generators/`.

| Caminho antigo | Motivo da remoção | Substituto atual |
| --- | --- | --- |
| `src/rendering/{bark-v7,botanical-textures,botanical-textures-v4,boxwood-material,flower-bake-v6,flower-textures-v5,shrub-v3-material,tree-viewport,vegetation-style-material}.ts` | Misturava renderização de edifícios e de vegetação no mesmo diretório | `src/rendering/vegetation/*` |
| `src/ui/{tree-lab,shrub-lab,nature-inspector,vegetation-style-controls}.ts` e `src/ui/tree-lab.css` | Misturava inspetor de edifícios com laboratórios do Nature Studio e duplicava utilitários | `src/ui/vegetation/*` (e `lab-shared.ts` / `nature-lab.css`) |
| Vetores, curvas Bézier e ruído duplicados em cada gerador/textura | Copy-paste em mais de dez arquivos com risco de divergência | `src/core/geometry/{vector,curve,mesh}.ts` e `src/core/noise.ts` |

## Próximos pontos de manutenção

- Disponibilizar Objetos de cena no catálogo quando o gerador dessa categoria estiver implementado.
- Expandir as verificações de interação em navegadores e telas de toque.
- Medir a frequência e o custo da reconstrução da cena durante o arraste de controles para identificar ajustes de desempenho.

As mudanças entregues estão no [changelog](CHANGELOG.md).

## Expansão procedural de assets e ambientes (planejada)

138 famílias e composições. O [catálogo de expansão](docs/props/README.md) contém a fila de 25 prioridades, a distribuição e os guias. A [fundação técnica](docs/props/FUNDACAO_TECNICA.md) descreve contratos, seed, motores, LOD, exportação e critérios de validação; as [referências visuais](docs/props/REFERENCIAS_VISUAIS.md) orientam a qualidade artística. Todos os itens abaixo são propostas, não funcionalidades concluídas. Variantes são detalhadas nos guias.

### Fundação mínima (pré-requisito)

- [x] Contrato de asset, PRNG determinístico e receitas versionadas para árvores e arbustos, validados por testes e importação.
- [ ] Conectores e superfícies de suporte para compor assets em cena.
- [ ] Baseline visual, testes de geometria, LOD, desempenho e exportação.

### P0 — Essencial (18)

[Instruções por gerador](docs/props/P0_ESSENCIAIS.md)

- [ ] Árvores frondosas (geradores V8–V10 com fusão lenhosa, copa em lobos e acabamento, mais seis estilos adicionais; núcleo geométrico, testes, build e WebGL verificados; revisão artística pendente)
- [ ] Coníferas
- [ ] Arbustos (gerador independente V1, seis presets e sete estilos experimentais; testes, build e WebGL verificados; revisão artística pendente)
- [ ] Flores
- [ ] Gramíneas
- [ ] Pedras
- [ ] Cercas vivas
- [ ] Vasos e jardineiras
- [ ] Cercas
- [ ] Muros
- [ ] Portões
- [ ] Calçadas
- [ ] Ruas
- [ ] Escadas
- [ ] Rampas
- [ ] Pisos modulares
- [ ] Plataformas
- [ ] Postes de iluminação

### P1 — Alta reutilização (34)

[Instruções por gerador](docs/props/P1_ALTA.md)

- [ ] Bancos
- [ ] Lixeiras
- [ ] Placas
- [ ] Hidrantes
- [ ] Caixas de correio
- [ ] Floreiras
- [ ] Balizadores
- [ ] Bicicletários
- [ ] Pontos de ônibus
- [ ] Fontes decorativas
- [ ] Quiosques
- [ ] Toldos
- [ ] Caixas
- [ ] Barris
- [ ] Baús
- [ ] Sacos
- [ ] Cestos
- [ ] Garrafas
- [ ] Potes e frascos
- [ ] Paletes
- [ ] Contêineres
- [ ] Baldes
- [ ] Cordas e correntes
- [ ] Carrinhos de mão
- [ ] Cogumelos
- [ ] Samambaias
- [ ] Cactos
- [ ] Palmeiras
- [ ] Trepadeiras
- [ ] Troncos caídos
- [ ] Tocos
- [ ] Galhos
- [ ] Folhas caídas
- [ ] Plantas aquáticas

### P2 — Temáticos (51)

[Instruções por gerador](docs/props/P2_TEMATICOS.md)

- [ ] Mesas
- [ ] Cadeiras
- [ ] Bancos e banquetas
- [ ] Sofás
- [ ] Camas
- [ ] Estantes
- [ ] Armários
- [ ] Cômodas
- [ ] Balcões
- [ ] Luminárias
- [ ] Tapetes
- [ ] Cortinas
- [ ] Quadros e espelhos
- [ ] Livros
- [ ] Almofadas
- [ ] Eletrodomésticos
- [ ] Plantações
- [ ] Hortaliças
- [ ] Frutas
- [ ] Árvores frutíferas (futuro módulo Pomar: [especificação](docs/props/POMARES.md); sem implementação nesta etapa)
- [ ] Abóboras
- [ ] Canteiros
- [ ] Fardos de feno
- [ ] Espantalhos
- [ ] Poços
- [ ] Bebedouros
- [ ] Carroças
- [ ] Moinhos
- [ ] Tochas e lanternas
- [ ] Barracas de mercado
- [ ] Placas medievais
- [ ] Pilares
- [ ] Arcos
- [ ] Ruínas
- [ ] Cristais
- [ ] Altares
- [ ] Lápides
- [ ] Bandeiras e estandartes
- [ ] Fogueiras
- [ ] Pontes rústicas
- [ ] Tendas
- [ ] Máquinas de venda
- [ ] Expositores
- [ ] Letreiros
- [ ] Tubulações
- [ ] Dutos de ventilação
- [ ] Tanques
- [ ] Transformadores
- [ ] Equipamentos de climatização
- [ ] Andaimes
- [ ] Barreiras

### P3 — Complexos (20)

[Instruções por gerador](docs/props/P3_COMPLEXOS.md)

- [ ] Terrenos
- [ ] Montanhas
- [ ] Penhascos
- [ ] Cavernas
- [ ] Ilhas
- [ ] Rios
- [ ] Lagos
- [ ] Cachoeiras
- [ ] Praias
- [ ] Pontes
- [ ] Trilhos
- [ ] Túneis
- [ ] Redes de cabos
- [ ] Automóveis
- [ ] Caminhões
- [ ] Motocicletas
- [ ] Bicicletas
- [ ] Barcos
- [ ] Aeronaves
- [ ] Robôs e drones

### P4 — Composição de ambientes (15)

[Instruções por gerador](docs/props/P4_AMBIENTES.md)

- [ ] Jardins
- [ ] Praças
- [ ] Florestas
- [ ] Fazendas
- [ ] Acampamentos
- [ ] Mercados
- [ ] Vilas medievais
- [ ] Quarteirões urbanos
- [ ] Cidades
- [ ] Masmorras
- [ ] Castelos
- [ ] Portos
- [ ] Parques
- [ ] Interiores completos
- [ ] Dioramas

A primeira entrega proposta é a árvore frondosa. A ordem artística das primeiras 25 famílias e as ondas de entrega estão no [índice do catálogo](docs/props/README.md). Marque um item concluído somente após implementação, revisão visual, testes e validação dos formatos de exportação.

### Refinamento de vegetação antes da expansão (V5–V10 experimental)

A V4 mostrou placas florais repetitivas; V5 introduziu corolas individuais e V6 introduziu bake de cachos. As três continuam experimentais. Referências: [pesquisa consolidada](docs/props/PESQUISA_VEGETACAO.md) e [experimentos de flores volumétricas](docs/props/FLORES_VOLUMETRICAS.md).

- [ ] P0: executar build e testes completos da branch; fixar baseline WebGL real e capturas V4 (carvalho e ipê-amarelo).
- [ ] P0: validar casca, raízes contínuas, perfil lenhoso e UVs do protótipo V7 (núcleo isolado verificado); melhorar raízes alongadas, fundir bifurcações e avaliar texturas originais e CC0/PBR com iluminação real.
- [ ] P0: comparar cards individuais e corola tubular 3D, com cachos seedados de profundidade e orientação independentes (protótipo V5 implementado, geometria e prévia Canvas verificadas isoladamente; WebGL e aprovação artística pendentes).
- [ ] P0: revisar atlas e materiais florais, normal editing, translucidez, espaços negativos, variedade de estágios e parâmetros; aprovar um ipê de referência.
- [ ] P1: validar bake de cachos próprios e clouds (protótipo V6 implementado e núcleo verificado isoladamente), medir LODs/overdraw e implementar vento GPU ancorado; implementar GLB estático e validar reimportação.
- [ ] P1: generalizar somente após aprovação para demais ipês, jacarandá, flamboyant, cerejeira e outros perfis do catálogo de pesquisa.
- [ ] P2: impostores multivista, florestas e pomar futuro (escopo separado, sem frutificação nesta etapa).

- [ ] Validar V8 (núcleo isolado verificado): superfície implícita, transições para ramos finos, UVs e orçamento de resolução. V9: envelope e espaçamento de cachos, coerência entre LODs. V10: casca fibrosa, mapas e shader de transmissão aproximada em WebGL. Não marcar como concluído antes de build, render e exportação verificados.

### Flora Gen: direção de produto

- [ ] Validar inspetor com abas e catálogo em desktop/mobile/teclado nos laboratórios de árvores e arbustos.
- [ ] Validar os seis presets de arbusto independentes e os sete estilos (núcleo verificado isoladamente; WebGL e revisão artística pendentes).
- [ ] Refinar árvores cartoon (carvalho, salgueiro, bordo, bétula e ipês) com silhuetas e folhas esculpidas; revisar florada e proporções.
- [ ] GLB com cores de vértice e materiais; teste real WebGL e aprovação artística antes de expansão.

- [ ] Validar os sete estilos por categoria, seus parâmetros próprios e edição automática (prévia Canvas, build e WebGL verificados); medir latência dos geradores pesados e transições de câmera. Verificar importação/exportação e aparência antes de aprovar.

### Consolidação do Flora Gen

Estado em 28/11/2026: sete estilos por categoria e edição automática presentes no código. Nenhum dos estilos tem aprovação artística final; testes, build e WebGL verificados. Consulte [limitações por estilo](docs/props/CARTOON_E_ARBUSTOS.md#limitações-atuais-28112026) e [evidências](docs/props/ENTREGA_ARVORES.md). Esta fila técnica complementa, sem substituir, as prioridades P0–P4 das 138 famílias. Aqui P0 = bloqueador de qualidade/validação, P1 = alta prioridade após baseline, P2 = expansão.

#### P0 · validação, interface e qualidade visual

| ID | Pendência | Critério de aceite proposto |
|---|---|---|
| NAT-01 | Build e regressões do repositório; ambiente WebGL e prévia do build real | `npm ci`, `npm test`, `npm run build` bem-sucedidos; abrir rotas reais sem erros, V1–V10 e sete estilos por categoria; preservar receitas e arquitetura. |
| NAT-02 | Edição automática e controles por estilo | Cada parâmetro visível tem efeito mensurável/visual; nenhuma opção incompatível; verificar valores inválidos, mudanças rápidas, câmera, troca de modelo/estilo/versão e importação. |
| NAT-03 | Baseline artístico reproduzível | Aprovar carvalho, ipê-amarelo e arbusto florido em cada estilo; vistas frente, lateral, topo e detalhe, luz fixa, seed registrada. Capturas Three.js, não só Canvas. |
| NAT-04 | Madeira e arquitetura Stylized | Raízes naturais, junções suaves, espessuras hierárquicas, UVs coerentes, casca menos repetitiva e silhueta específica por espécie. Sem ilhas ou faces inválidas. |
| NAT-05 | Folhas, flores e copas Stylized | Atlas com volume, variação e alpha coerente; cachos sem placas evidentes; estágios distintos; teste de iluminação traseira, LODs e cobertura sem colisões grosseiras. |
| NAT-06 | Cartoon Cozy | Copas esculpidas coesas, troncos e raízes com proporções próprias, folhas e pétalas reconhecíveis por espécie, orçamento geométrico menor sem perder leitura. |
| NAT-07 | Low Poly Faceted | Geometria deliberadamente simplificada, normais por face, flores econômicas e paleta consistente, inclusive ipês. |
| NAT-08 | Hand Painted | Atlas e materiais originais com pinceladas direcionais e variação de pigmentação; textura distinta de casca, folhas e pétalas; leitura próxima e distante. |
| NAT-09 | Toon Fantasy | Silhuetas próprias, faixas de luz e sombras previsíveis, opções de contorno quando úteis; validar iluminação e parâmetros no shader real. |
| NAT-10 | Voxel | Ocupação sem lacunas indevidas, resolução controlada, faces internas removidas e mesclagem de faces externas; movimento que preserve blocos. |
| NAT-11 | Retro PS1 | Modelos e flores econômicos, atlas pixelados, paleta e precisão configuráveis; efeitos retrô opcionais sem chamar de emulação completa. |
| NAT-12 | Arbustos independentes | Seis presets com silhueta, folhas e flores específicas; dimensões e base coerentes; cerca viva modular tratada separadamente; compatibilidade de receitas legadas. |

#### P1 · consolidação técnica e produto

| ID | Pendência | Critério de aceite proposto |
|---|---|---|
| NAT-13 | Desempenho durante edição | Medir tempo p50/p95 de geração e resposta, FPS e memória em dispositivo de referência. Avaliar workers, cancelamento de geração obsoleta, prévia leve durante arraste e cache de materiais/geometria. |
| NAT-14 | LOD, instancing e overdraw | Definir orçamentos por estilo e prop; reduzir malhas, chamadas e transparência; transições com silhueta/âncoras estáveis. Testar uma árvore e uma cena densa. |
| NAT-15 | Vento hierárquico e materiais vegetais | Vento GPU com ancoragem em tronco, galhos, folhas e flores; verificar repouso, amplitude, direção e LOD. Transmissão/normal map validados sob luz real; avaliar depth/paralaxe opcional. |
| NAT-16 | Exportação GLB/glTF e interoperabilidade | Reimportar em Three.js e Blender; escala, pivô, geometria, cores, alpha, UV e materiais preservados quando suportados. Documentar fallback de shaders/vento; OBJ/JSON continuam disponíveis. |
| NAT-17 | UX integrada e persistência | Catálogo de vegetação com miniaturas renderizadas, parâmetros filtrados, presets próprios, estados de geração e erro, restaurar/undo/redo, teclado e toque. Uma prévia derivada do mesmo build. |
| NAT-18 | Fundação modular comum | Contrato de asset, conectores, limites, superfícies de suporte, seed e versão; reuso sem quebrar receitas existentes. Validar integração com arquitetura e futuros props. |
| NAT-19 | Testes de qualidade contínuos | Matriz de espécies, estilos, estágios, LODs, seeds e importação; regressões visuais e geométricas; medir desempenho e registrar aprovação sem atualizar baselines indiscriminadamente. |

#### P2 · expansão após consolidação

| ID | Pendência | Próxima entrega |
|---|---|---|
| NAT-20 | Coníferas, pedras, flores e gramíneas | Geradores independentes na fila artística original; compartilhar motores e estilos; aprovar referência visual antes de multiplicar presets. |
| NAT-21 | Cercas vivas, vasos e jardineiras | Módulos conectáveis e encaixe de plantas; não confundir preset de arbusto com gerador de cerca viva contínua. |
| NAT-22 | Demais props essenciais e utilitários | Retomar as primeiras 25 famílias do catálogo, incluindo cercas, muros, caixas, barris, postes e bancos. |
| NAT-23 | Vegetação complementar | Cogumelos, samambaias, cactos, palmeiras, trepadeiras, troncos, tocos e demais famílias da fila P1. |
| NAT-24 | Novas espécies ornamentais | Jacarandá, flamboyant, cerejeira e demais perfis da pesquisa, após aprovação dos ipês. |
| NAT-25 | Pomar (adiado por decisão de escopo) | Módulo separado com estágios de crescimento, botão, flor, fruto verde/maduro e colheita; não implementar agora. |
| NAT-26 | Composição de ambientes | Após biblioteca e exportação estáveis, espalhamento, biomas, jardins e florestas, depois demais famílias P2–P4. |

**Ordem recomendada:** NAT-01 a NAT-03 primeiro; depois refinar os sete estilos e arbustos em pequenos lotes, sem criar nova versão apenas para acumular recursos. NAT-13 a NAT-19 podem avançar quando necessários para atingir os critérios P0. Os IDs não representam prazos nem funcionalidades entregues. Todas as linhas continuam abertas; a priorização é proposta técnica.

#### Pesquisa de arbustos V2 (detalhamento de NAT-12)

A revisão do código confirmou que todos os estilos partem de volumes opacos de copa e que Stylized denso é adaptado ao material Cartoon. Priorizar [SHR-01 a SHR-08](docs/props/PESQUISA_ARBUSTOS.md#plano-de-implementação-e-aceitação): esqueleto multicaules, folhas reais/sprays, perfis de azaleia e hortênsia, representações e materiais específicos por estilo, LOD e vento. O buxinho Stylized deve ser aprovado sem massas opacas de copa. Preservar V1, não introduzir pomar. Nenhum item novo implementado. Consulte a [biblioteca HTML](docs/pesquisa/index.html).

**Arbustos V2:** SHR-01 a SHR-04 parcialmente implementados no Buxinho Stylized: contrato versionado, grafo, folhas e mapas PBR. Prévia Canvas validada isoladamente, sem build real. Custo acima dos alvos e copa ainda aberta; priorizar distribuição de base, atlas de sprays e LOD por grupos antes de outras espécies/estilos. SHR-05 a SHR-08 continuam abertos.

**Atualização V3:** seis perfis e sete estilos implementados experimentalmente. SHR-04 avançou com bake de folhas, galhos e flores nos LODs híbridos (126 combinações exercitadas no núcleo isolado). Priorizar WebGL real e qualidade de silhueta, reduzir LOD0 e LOD1 florido, cache/worker de atlas, exportação de materiais e transição de LOD. Todos os critérios SHR continuam abertos até aceite. Veja [evidências](docs/props/PESQUISA_ARBUSTOS.md#arbustos-v3-seis-perfis-sete-estilos-e-folhagem-híbrida).

**Refinamento V3:** perfil orgânico adaptativo, preenchimento basal, brotos de lacuna, pecíolos e sépalas da hortênsia. Todos os seis LOD0 Stylized reduziram triângulos na comparação isolada, mas permanecem acima do alvo. Próxima prioridade: validar o aplicativo real, corrigir silhueta e reduzir o custo LOD0 por importância visual. SHR-01 a SHR-08 continuam parcialmente implementados; aceite artístico e desempenho abertos. [Comparação](docs/pesquisa/arbustos-closeup.html).

### AQU-02 · Refinamento V2 (em validação)

- [x] V2 opcional: borda da Victoria, nervuras ramificadas, florada em camadas, receptáculo do lótus, raízes finas do aguapé, mapas normais derivados.
- [x] Prévia HTML autônoma a partir do build real; vistas superior, lateral e submersa.
- [ ] Aprovação visual das sete espécies e benchmark no navegador; correnteza e novos perfis depois.

### AQU-02 · Lagoa de apresentação

- Implementados plano segmentado animado por GPU, Fresnel aproximado, seis respostas de composição, controles de cena e pausa em agitação zero. Aguardam validação visual WebGL e medição de frame time. Flutuabilidade, colocação de múltiplas plantas e reflexões reais ficam para uma fase posterior.

### AQU-03 · Composição experimental

- Seleção, duplicação, remoção, posicionamento, escala, rotação e persistência de até oito exemplares. Flutuação vertical sincronizada com a superfície, sem inclinação ou deslocamento horizontal. Validação visual e medição em hardware real pendentes. Próximos: posicionamento por clique/arraste, reflexos reais opcionais, novos perfis botânicos.

### AQU-03 · Manipulação direta

- Modo de posicionamento por raycast, arraste no plano XZ, cancelamento por Esc e campos sincronizados. Layout V2 com aparência da lagoa e importação V1. Validação interativa WebGL pendente; próximos reflexos e correnteza.

### AQU-04 · Óptica e dinâmica

- Reflexão planar com câmera espelhada e corte na superfície; alvo reduzido por perfil, sem recursão; cáusticas projetadas proceduralmente; correnteza e flexão de órgãos na GPU, inclinação leve de flutuantes. Testes de matemática, persistência e build. Validação de shaders e custo em WebGL real ainda necessária. Próximas entregas botânicas aguardam revisão.
