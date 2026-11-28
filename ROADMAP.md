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

- [ ] Árvores frondosas (protótipo V4 com foliage cards, texturas PBR, ipês, florada e vento na branch `feat/p0-procedural-props`; núcleo geométrico validado isoladamente, integração Three.js e revisão artística pendentes)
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

