# P4 · Composição de ambientes

[Índice](README.md) · [Roadmap](../../ROADMAP.md) · [Fundação técnica](FUNDACAO_TECNICA.md)

**Estado: planejado.** Cada linha é uma ficha técnica; os parâmetros, algoritmos e verificações são propostas, não recursos implementados. Componha geradores existentes em vez de duplicar suas malhas.

| Gerador | Variantes | Parâmetros | Motores | Como desenvolver | Aceitação específica |
|---|---|---|---|---|---|
| Jardins | Formal, natural, residencial | contorno, caminhos, densidade | Layout + Scattering | Reserve caminhos e zonas de plantio; combine flores, arbustos, fontes e vasos por paleta. | Caminhos livres; plantas dentro de áreas. |
| Praças | Urbana, medieval, jardim | planta, eixos, pontos focais | Layout + Tiling | Divida área em piso, circulação e núcleos; distribua bancos, postes e vegetação em bordas. | Circulação contínua; assentos e postes válidos. |
| Florestas | Temperada, conífera, tropical | bioma, densidade, clareiras | Scattering + Terrain | Use distribuição com distância mínima e máscara de inclinação; sub-seed por tile e espécie. | Sem sobreposição grosseira; clareiras e trilhas livres. |
| Fazendas | Hortas, grãos, pomar | parcelas, crescimento, irrigação visual | Layout + Botanical | Divida terreno em lotes e caminhos; distribua cultivos por linhas; encaixe cercas e celeiros. | Acesso aos lotes; estágios determinísticos. |
| Acampamentos | Rural, fantasia, exploração | tendas, centro, estoque | Layout + Assembly | Reserve área central de fogueira; posicione tendas orientadas para entrada e props de carga. | Entradas livres; objetos não colidem. |
| Mercados | Medieval, feira urbana | corredores, bancas, tema | Layout + Assembly | Gere corredores e slots de bancas; distribua expositores e produtos por tema. | Corredores acessíveis; mercadorias apoiadas. |
| Vilas medievais | Compacta, linear, murada | rede viária, lotes, tema | Grammar + Layout | Gere ruas e lotes; instancie casas com fachadas para a rua, poços e muralhas. | Acessos conectados; identidade arquitetônica. |
| Quarteirões urbanos | Residencial, comercial, misto | lotes, ruas, recuos | Layout + Tiling | Crie polígono de quadra e lotes orientados; distribua prédios, calçadas e mobiliário. | Sem lotes sobrepostos; frente e acesso válidos. |
| Cidades | Bairros, centro, periferia | grafo, zoneamento, densidade | Grammar + Layout | Gere grafo de ruas e zonas; preencha por quarteirões; streaming/tile e LOD por distância. | Grafo conectado; fronteiras coerentes entre tiles. |
| Masmorras | Salas, corredores, ruínas | grafo, salas, portas | Layout + Assembly | Gere grafo de salas com caminho garantido; encaixe corredores e portas; decore slots. | Conectividade verificável; vãos livres. |
| Castelos | Fortaleza, torre, pátio | planta, muralhas, torres | Grammar + Assembly | Gere perímetro e torres em nós; reserve portões e pátios; encaixe escadas e volumes. | Muralhas contínuas; acesso ao pátio. |
| Portos | Pesca, comércio | margem, docas, armazéns | Layout + Terrain | Amostre margem e posicione docas perpendiculares; barcos em sockets e depósitos em terra. | Docas na água; caminho terrestre conectado. |
| Parques | Urbano, natural | trilhas, lagos, biomas | Layout + Scattering | Gere rede de caminhos e zonas naturais; combine água, vegetação e bancos. | Trilhas conectadas; bancos acessíveis. |
| Interiores completos | Casa, loja, escritório | planta, circulação, móveis | Layout + Assembly | Reserve aberturas, corredores e volumes; monte móveis por paredes e superfícies de suporte. | Sem bloquear portas; colisões e circulação validadas. |
| Dioramas | Cozy, fantasia, urbano | tema, enquadramento, escala | Layout + Art direction | Selecione kit coerente, ponto focal e camadas de composição; gere base recortada e câmera de apresentação. | Silhueta legível e paleta coerente; exportação da cena. |

## Execução

Implemente uma família por PR, valide a aparência e as invariantes, depois amplie presets, LODs e exportação. Use a [fundação técnica](FUNDACAO_TECNICA.md) para critérios comuns, orçamento e regras de compatibilidade. Não disponibilize categorias no catálogo antes de sua implementação e testes.
