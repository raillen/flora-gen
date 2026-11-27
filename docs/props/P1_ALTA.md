# P1 · Alta — props universais e vegetação complementar

[Índice](README.md) · [Roadmap](../../ROADMAP.md) · [Fundação técnica](FUNDACAO_TECNICA.md)

**Estado: planejado.** As variantes são famílias de presets, não funcionalidades prontas. Cada linha é uma ficha de implementação. A complexidade deve ser refinada por protótipo. Aplique os critérios comuns do guia técnico e as verificações específicas abaixo.

| Gerador | Variantes | Parâmetros | Motores | Como desenvolver | Aceitação específica |
|---|---|---|---|---|---|
| Bancos | Praça, jardim, madeira, metal | assento, encosto, braços, pés | Bevel + Panel | Gere estrutura e ripas com curvatura leve; encaixe pés e braços; declare assento como suporte. | Pés no chão; ripas espaçadas; altura coerente. |
| Lixeiras | Urbana, seletiva, contêiner | volume, tampa, abertura | Revolution + Panel | Gere recipiente oco, aro e tampa com pivô; diferencie cores e aberturas por tipo. | Tampa encaixa e não atravessa; cavidade visível. |
| Placas | Trânsito, comércio, orientação | formato, suporte, texto, símbolo | Bevel + Panel | Extrude contorno 2D, poste e fixadores; use textura Canvas para sinais e texto. | Texto legível e voltado para frente; pivô no solo ou parede. |
| Hidrantes | Moderno, clássico | corpo, válvulas, conexões | Revolution + Assembly | Gere corpo por perfil; adicione bocais e tampas em eixos radiais; detalhe por chanfros. | Bocais conectados; base apoiada. |
| Caixas de correio | Residencial, urbana | formato, abertura, suporte | Panel + Bevel | Modele caixa oca ou frente rebaixada, fenda e porta separada; suporte opcional. | Fenda visível; dobradiça coerente. |
| Floreiras | Pública, suspensa, modular | dimensões, materiais, plantas | Bevel + Botanical | Reutilize jardineira; adicione suportes de parede ou base e encaixes de plantas. | Fixação compatível; planta não atravessa borda. |
| Balizadores | Pedra, metal, madeira | altura, seção, emissão | Revolution + Bevel | Crie perfil cilíndrico ou poligonal, tampa e faixa reflexiva/emissiva. | Base plana; espaçamento de módulos configurável. |
| Bicicletários | Arco, individual | curvatura, quantidade, espaçamento | Sweep + Tiling | Varra tubo em U; adicione placas de base e repita por espaçamento. | Arcos apoiados; reserva de área para bicicletas. |
| Pontos de ônibus | Moderno, rural | cobertura, bancos, painéis | Assembly + Panel | Monte pilares, cobertura e banco reutilizado; encaixe placas e painéis transparentes. | Área de entrada livre; sem pilares sobre o assento. |
| Fontes decorativas | Circular, clássica, moderna | bacias, níveis, coluna, água | Revolution + Assembly | Gere bacias ocas concêntricas e coluna; superfície de água separada; partículas opcionais. | Água dentro da bacia; níveis suportados. |
| Quiosques | Comercial, turístico | cobertura, balcão, aberturas | Panel + Assembly | Monte estrutura, balcão e cobertura por módulos; use aberturas reais ou rebaixos. | Acesso e balcão livres; suporte de mercadorias. |
| Toldos | Reto, curvo, retrátil | largura, profundidade, tecido | Fabric + Sweep | Gere tecido paramétrico tensionado entre barras; adicione braços e fixação de parede. | Sem tecido atravessando estrutura; pivô de parede. |
| Caixas | Madeira, plástico, papelão | dimensões, tábuas, reforços | Panel + Bevel | Gere paredes e fundo, tábuas ou abas; opção aberta/fechada; detalhe bordas. | Cavidade e tampa coerentes; stack connector. |
| Barris | Madeira, metal, fantasia | perfil, aros, tampa, curvatura | Revolution + Panel | Revolucione perfil convexo com tampas e aros; use tábuas/juntas por UV ou segmentos. | Aros seguem perfil; base plana; abertura opcional. |
| Baús | Simples, ornamentado, tesouro | tampa, dobradiças, fechos | Bevel + Revolution | Modele caixa oca, tampa curva ou plana com pivô traseiro e ferragens. | Abre sem clipping; conteúdo encaixável. |
| Sacos | Grãos, farinha, areia | volume, deformação, amarração | Loft + Fabric | Interpole seções assimétricas, feche base, afunile boca; crie pregas radiais e cordão. | Silhueta macia; sem auto-interseção; base achatada. |
| Cestos | Vime, madeira, tecido | perfil, trama, alça | Revolution + Sweep | Gere recipiente oco; trama por textura ou curvas em LOD0; alças conectadas. | Espessura e abertura reais; trama não explode draw calls. |
| Garrafas | Vidro, cerâmica, poções | perfil, gargalo, tampa | Revolution | Revolucione perfil, crie gargalo e tampa; parede interna quando aberta; material líquido opcional. | Gargalo sem degeneração; escala e base coerentes. |
| Potes e frascos | Alimento, alquimia, decoração | diâmetro, altura, abertura | Revolution | Reutilize perfil com lábio, cavidade e tampa; variantes por material. | Tampa encaixa; base plana; conteúdo opcional. |
| Paletes | Madeira, plástico | tábuas, espaçamento, dimensões | Panel + Tiling | Monte travessas e tábuas espaçadas; mantenha folga para garfos e suporte superior. | Sem sobreposição de tábuas; empilhamento alinhado. |
| Contêineres | Industrial, marítimo | comprimento, portas, corrugação | Panel + Bevel | Gere painel corrugado por perfil repetido, pilares de canto e portas articuladas. | Pivôs e empilhamento; corrugação em textura nos LODs baixos. |
| Baldes | Madeira, metal, plástico | perfil, alça, espessura | Revolution + Sweep | Gere recipiente afunilado oco e alça curva presa a dois pontos. | Alça não atravessa borda; fundo fechado. |
| Cordas e correntes | Enrolada, suspensa, esticada | curva, espessura, elos | Sweep + Tiling | Varra perfil helicoidal simplificado ou elos alternados ao longo de curva; ajuste comprimento. | Elos alternados conectados visualmente; LOD simplificado. |
| Carrinhos de mão | Rural, jardim, construção | caçamba, roda, suportes | Loft + Assembly | Modele caçamba aberta por seções, chassis tubular, roda com eixo e duas pernas. | Roda gira em pivô; caçamba não atravessa chassis. |
| Cogumelos | Comum, venenoso, fantasia | chapéu, caule, manchas | Revolution + Loft | Gere caule e chapéu com perfis assimétricos; manchas por textura ou instâncias. | Chapéu conectado; base no chão. |
| Samambaias | Pequena, tropical | frondes, folhas, curvatura | Botanical + Sweep | Gere frondes arqueadas com folíolos alternados afunilados; varie abertura e tamanho. | Folíolos ligados; silhueta radial coerente. |
| Cactos | Colunar, globular, ramificado | ramos, nervuras, espinhos | Loft + Branching | Gere seções nervuradas e ramos afunilados; espinhos agrupados ou texturizados. | Ramos conectados; sem espinhos flutuantes. |
| Palmeiras | Tropical, coqueiro | tronco, curvatura, folhas | Sweep + Botanical | Varra tronco curvo com anéis discretos; distribua frondes no ápice; frutos opcionais. | Folhas presas ao topo; silhueta reconhecível. |
| Trepadeiras | Hera, glicínia, videira | trajeto, ramos, folhas | Sweep + Botanical | Amostre superfície de suporte e gere caminhos aderentes; distribua folhas e flores. | Sem atravessar parede; conexão na raiz. |
| Troncos caídos | Inteiro, quebrado, oco | comprimento, casca, galhos | Loft + Fracture | Gere tronco horizontal afunilado, seções de quebra e cavidade opcional; galhos curtos. | Contato com solo; anéis coerentes nas extremidades. |
| Tocos | Cortado, envelhecido | raio, raízes, anéis | Loft + Branching | Gere tronco curto irregular com raízes expostas e seção de corte texturizada. | Base apoiada; topo fechado ou oco intencionalmente. |
| Galhos | Seco, ramificado | curvatura, bifurcação, espessura | Sweep + Branching | Gere ramos recursivos rasos com diâmetro decrescente e terminais quebrados. | Sem desconexão; pivô na origem. |
| Folhas caídas | Seca, verde, outonal | contorno, nervuras, curvatura | Botanical + Scattering | Triangule contorno com nervura central; aplique curvatura; espalhe por sub-seed. | Não enterra nem flutua; versão de baixa densidade. |
| Plantas aquáticas | Vitória-régia, junco, taboa | folhas, caule, distribuição | Botanical + Sweep | Gere discos recortados na água ou hastes verticais; use âncora na superfície aquática. | Altura relativa à água; sem plantas fora da zona válida. |

## Sequência

Implemente uma família por PR: contrato e preset de referência → geometria → materiais → parâmetros e seeds → conectores/LOD → testes e exportação. Comece pelo primeiro gerador desta fase. Aproveite os módulos existentes, especialmente `src/building/terrain.ts`, `geometry.ts` e `parts.ts` quando aplicável, sem alterar contratos legados sem migração.
