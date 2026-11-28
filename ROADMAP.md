# Roadmap

## Entregue

- Separar o protótipo HTML em módulos TypeScript para estado, geração, renderização, controles e exportação.
- Empacotar bibliotecas, fontes, estilos e ícones localmente com Vite.
- Documentar a estrutura e as normas de implementação. Incluir no projeto as skills instaladas que se aplicam à manutenção.
- Acompanhar a compatibilidade dos quatro presets com regressões de geometria e receita.
- Organizar a edição em abas e reunir os modelos em um catálogo com seletor de categorias.
- Adicionar a aba Arquitetura com anexos, balanços, comércio, revestimentos por andar, aberturas, coberturas e acessos externos.

## Próximos pontos de manutenção

- Disponibilizar Objetos de cena no catálogo quando o gerador dessa categoria estiver implementado.
- Expandir as verificações de interação em navegadores e telas de toque.
- Medir a frequência e o custo da reconstrução da cena durante o arraste de controles para identificar ajustes de desempenho.

As mudanças entregues estão no [changelog](CHANGELOG.md).

## Expansão procedural de assets e ambientes (planejada)

138 famílias e composições. O [catálogo de expansão](docs/props/README.md) contém a fila de 25 prioridades, a distribuição e os guias. A [fundação técnica](docs/props/FUNDACAO_TECNICA.md) descreve contratos, seed, motores, LOD, exportação e critérios de validação; as [referências visuais](docs/props/REFERENCIAS_VISUAIS.md) orientam a qualidade artística. Todos os itens abaixo são propostas, não funcionalidades concluídas. Variantes são detalhadas nos guias.

### Fundação mínima (pré-requisito)

- [ ] Contrato de asset, PRNG determinístico e receitas versionadas (implementação inicial para árvores na branch experimental; validação pendente).
- [ ] Motores geométricos necessários à primeira família, materiais compartilhados, conectores e superfícies de suporte.
- [ ] Baseline visual, testes de geometria, LOD, desempenho e exportação.

### P0 — Essencial (18)

[Instruções por gerador](docs/props/P0_ESSENCIAIS.md)

- [ ] Árvores frondosas (protótipos V8–V10 com fusão lenhosa, copa em lobos e acabamento na branch `feat/p0-procedural-props`; núcleo geométrico validado isoladamente, integração Three.js e revisão artística pendentes)
- [ ] Coníferas
- [ ] Arbustos (protótipo de múltiplas hastes no laboratório V3; revisão artística e integração pendentes)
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

### Nature Studio: direção de produto

- [ ] Validar inspetor com abas e catálogo em desktop/mobile/teclado; integrar categorias ao editor principal sem duplicar recursos.
- [ ] Validar os seis presets de arbusto independentes e estilos Cartoon Cozy/Stylized denso (núcleo verificado isoladamente; WebGL e revisão artística pendentes).
- [ ] Refinar árvores cartoon (carvalho, salgueiro, bordo, bétula e ipês) com silhuetas e folhas esculpidas; revisar florada e proporções.
- [ ] GLB com cores de vértice e materiais; teste real WebGL e aprovação artística antes de expansão.

- [ ] Validar os sete estilos por categoria, seus parâmetros próprios e edição automática (prévia Canvas verificada; build WebGL pendente); medir latência dos geradores pesados e transições de câmera. Verificar build, WebGL, importação/exportação e aparência antes de aprovar.
