# P0 · Essencial — natureza e infraestrutura

[Índice](README.md) · [Roadmap](../../ROADMAP.md) · [Fundação técnica](FUNDACAO_TECNICA.md)

**Estado: planejado.** As variantes são famílias de presets, não funcionalidades prontas. Cada linha é uma ficha de implementação. A complexidade deve ser refinada por protótipo. Aplique os critérios comuns do guia técnico e as verificações específicas abaixo.

| Gerador | Variantes | Parâmetros | Motores | Como desenvolver | Aceitação específica | Complexidade estimada |
|---|---|---|---|---|---|---|
| Árvores frondosas | Carvalho, salgueiro, bordo, bétula | altura, afunilamento, ângulos, níveis, copa, idade, estação | Sweep + Branching + Botanical | Crie esqueleto recursivo com sub-seeds por galho; faça tronco e ramos por perfis afunilados; distribua massas de copa nos terminais; adicione raízes e folhas instanciadas conforme LOD. | Base no solo; galhos conectados; silhuetas diferentes por espécie; inverno sem folhas; LOD mantém copa. | Alta |
| Coníferas | Pinheiro, abeto, cipreste | altura, níveis, diâmetro, espaçamento, inclinação | Branching + Sweep | Distribua verticilos ao longo do tronco com redução de comprimento; modele volumes de agulhas em cunhas ou copas irregulares; varie fase e inclinação. | Sem cones desconectados; silhueta cônica ou colunar conforme espécie. | Média |
| Arbustos | Redondo, alongado, florido | volume, densidade, altura, folhagem, flores | Branching + Botanical | Gere ramos baixos divergentes; agrupe folhagem em massas deformadas; use instâncias de folhas/flores nas regiões externas. | Não flutua; cobertura coesa; versões com e sem flor. | Baixa |
| Flores | Margarida, tulipa, girassol, rosa | pétalas, camadas, abertura, curvatura, caule, folhas | Botanical + Sweep | Varra o caule afunilado; gere pétalas com superfície paramétrica de largura variável e curvatura dupla; distribua por simetria radial/espiral; modele miolo e sépalas. | Pétalas ancoradas, botão e flor aberta, frente/lateral coerentes. | Média |
| Gramíneas | Grama, capim alto, tufos secos | altura, largura, curvatura, densidade, vento | Botanical + Scattering | Gere fitas trianguladas afuniladas com inclinação, agrupadas por tufo; varie fase e cor; use instâncias em área e LOD reduzido. | Raízes no chão; ponta afilada; sem excesso de transparência. | Baixa |
| Pedras | Seixo, rocha, pedregulho | eixos, facetas, erosão, fissuras | Rock | Deforme malha convexa com ruído determinístico de baixa frequência; corte a base; controle facetas e planos, aplique variação de cor por face. | Sem faces invertidas; contato com solo; formatos distintos sem ruído excessivo. | Baixa |
| Cercas vivas | Retas, curvas, aparadas | comprimento, altura, densidade, perfil | Scattering + Rock | Amostre caminho e distribua massas de arbusto parcialmente sobrepostas; apare envelope superior e lateral; conectores nas pontas. | Sem buracos grandes; emenda contínua com outro módulo. | Baixa |
| Vasos e jardineiras | Cerâmica, madeira, concreto | perfil, espessura, diâmetro, altura, abertura | Revolution + Bevel | Gere perfil externo e interno com borda e fundo; para jardineira retangular use paredes extrudadas; adicione solo separado e encaixe de planta. | Cavidade real; planta encaixa sem atravessar fundo; pivô na base. | Baixa |
| Cercas | Madeira, ferro, rural, decorativa | comprimento, postes, altura, ritmo | Panel + Tiling | Amostre postes por intervalo; construa travessas e painéis ajustando o último vão; padronize conectores lineares e cantos. | Sem postes duplicados nas emendas; teste reta e curva. | Baixa |
| Muros | Tijolo, pedra, concreto, reboco | altura, espessura, blocos, acabamento | Panel + Tiling | Construa núcleo ou fiadas alternadas; use tijolos reais só na silhueta/detalhe próximo; crie topo e módulos de canto. | Fiadas alinhadas; sem frestas involuntárias; colisão simplificada. | Média |
| Portões | Simples, duplos, gradeados | largura, folha, dobradiças, painéis | Panel + Assembly | Separe postes e folhas; crie pivôs nas dobradiças, limitadores de abertura e encaixes de cerca. | Folhas abrem sem cruzar poste; largura corresponde ao vão. | Média |
| Calçadas | Retas, curvas, esquinas | largura, paginação, meio-fio | Tiling + Sweep | Gere superfície por faixa e contorno, com juntas na escala real; extrude meio-fio; crie módulos de esquina. | Bordas e alturas coincidem; UV contínua. | Média |
| Ruas | Asfalto, terra, pedra | largura, faixas, curva, cruzamento | Sweep + Tiling | Amostre spline com frames estáveis; gere faixa e marcações por comprimento; faça cruzamentos por polígonos planos. | Sem inversão em curva; conectores alinhados e sem degrau. | Alta |
| Escadas | Retas, L, U | altura, largura, degraus, patamar, corrimão | Panel + Sweep | Derive número de degraus da altura e distribua espelhos iguais; gere patamares, piso e corrimão pelo caminho. | Altura final exata; degraus uniformes; encaixe em plataforma. | Média |
| Rampas | Concreto, madeira, metal | inclinação, comprimento, largura | Sweep + Bevel | Gere superfície inclinada com espessura e apoio; derive inclinação de desnível/comprimento; adicione guarda-corpo opcional. | Conectores de entrada/saída coincidem com piso; sem frestas. | Baixa |
| Pisos modulares | Pedra, cerâmica, madeira | dimensões, paginação, junta | Tiling | Use grade/offset de fiadas ou mosaico; recorte bordas pelo contorno; gere UV com escala comum. | Peças vizinhas sem sobreposição; juntas consistentes. | Média |
| Plataformas | Deck, fundação, terraço | contorno, altura, espessura, suportes | Panel + Tiling | Extrude polígono de base; divida tábuas ou placas; gere apoios conforme vão; exponha superfície superior. | Pivô no solo; suporte de objetos e conexão com escada. | Média |
| Postes de iluminação | Moderno, clássico, medieval | altura, haste, braços, luminária | Revolution + Sweep | Modele base e haste por perfil; varra braços curvos; monte luminária com vidro e slot emissivo separado. | Luminária apoiada; variação dia/noite; sem luz real obrigatória. | Média |

## Sequência

Implemente uma família por PR: contrato e preset de referência → geometria → materiais → parâmetros e seeds → conectores/LOD → testes e exportação. Comece pelo primeiro gerador desta fase. Aproveite os módulos existentes, especialmente `src/building/terrain.ts`, `geometry.ts` e `parts.ts` quando aplicável, sem alterar contratos legados sem migração.

## Direção especializada: vegetação

Para árvores frondosas, coníferas, arbustos e flores, aplicar [PESQUISA_VEGETACAO.md](PESQUISA_VEGETACAO.md) e [FLORES_VOLUMETRICAS.md](FLORES_VOLUMETRICAS.md). As variantes ornamentais e os controles são detalhados nesses guias, sem multiplicar os itens de acompanhamento das 138 famílias.
