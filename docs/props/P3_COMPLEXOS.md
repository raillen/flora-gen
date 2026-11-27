# P3 · Sistemas ambientais e assets complexos

[Índice](README.md) · [Roadmap](../../ROADMAP.md) · [Fundação técnica](FUNDACAO_TECNICA.md)

**Estado: planejado.** Cada linha é uma ficha técnica; os parâmetros, algoritmos e verificações são propostas, não recursos implementados. Use os motores reutilizáveis e preserve o contrato de assets.

| Gerador | Variantes | Parâmetros | Motores | Como desenvolver | Aceitação específica | Complexidade estimada |
|---|---|---|---|---|---|---|
| Terrenos | Planície, colina, vale | resolução, altura, ruído, erosão | Terrain | Gere heightfield por ruído multi-escala; triangule tiles com bordas amostradas em coordenadas globais; atribua materiais por altura/inclinação. | Bordas sem costura; suporte de objetos e LOD. | Alta |
| Montanhas | Rochosa, nevada, vulcânica | amplitude, cristas, erosão | Terrain + Rock | Combine campos de cristas e erosão aproximada; defina neve por altura e inclinação. | Silhueta não repetitiva; sem degraus de LOD. | Alta |
| Penhascos | Costa, desfiladeiro | altura, estratos, perfil | Loft + Rock | Interpole perfis de seção irregulares com estratos; gere topo e base separados. | Sem auto-interseção; transição ao terreno. | Alta |
| Cavernas | Natural, cristalina | volume, abertura, câmaras | Fracture + Terrain | Comece por túneis extrudados e câmaras; depois campos de distância e remalhagem offline/worker. | Aberturas conectadas; normais internas; percurso livre. | Muito alta |
| Ilhas | Tropical, rochosa, flutuante | contorno, altura, erosão | Terrain + Loft | Use máscara de contorno no heightfield; para flutuantes gere parte inferior por loft. | Contorno fechado; transição água/terra ou fundo coerente. | Alta |
| Rios | Reto, sinuoso, ramificado | largura, curva, fluxo | Sweep + Terrain | Gere eixo por spline, margens e leito; aplique superfície de água seguindo declive; trate confluências. | Sem margens cruzadas; água acompanha leito. | Alta |
| Lagos | Natural, artificial | contorno, nível, profundidade | Terrain + Panel | Triangule contorno em nível constante e modele margens; água em material separado. | Sem água fora da margem; borda contínua. | Alta |
| Cachoeiras | Pequena, multinível | altura, largura, trajetória | Sweep + Fabric | Varra fita de água por curva entre níveis; espuma e partículas opcionais. | Origem e destino ligados à água; versão estática. | Alta |
| Praias | Arenosa, rochosa | perfil, maré, areia | Terrain + Scattering | Gere faixa de transição com gradiente de inclinação e materiais; distribua pedras/vegetação por zona. | Faixas contínuas; sem objetos submersos indevidos. | Alta |
| Pontes | Arqueada, suspensa, moderna | vão, tabuleiro, apoios | Sweep + Assembly | Gere caminho, tabuleiro e pilares/cabos conforme tipologia; calcule extremos e clearance visual. | Conectores alinhados; apoios atingem terreno. | Alta |
| Trilhos | Reta, curva, derivação | bitola, raio, dormentes | Sweep + Tiling | Varra dois perfis paralelos e distribua dormentes por distância; módulos de bifurcação. | Bitola constante; extremidades compatíveis. | Alta |
| Túneis | Rodoviário, ferroviário | seção, curva, comprimento | Sweep + Panel | Varra perfil aberto/fechado, separe piso e paredes, acrescente portal e encaixes. | Passagem livre; normais orientadas corretamente. | Alta |
| Redes de cabos | Elétrico, suspenso | vão, flecha, âncoras | Sweep | Gere catenária aproximada entre pontos e isoladores; subdivida por curvatura. | Pontas coincidentes; flecha e altura controladas. | Média |
| Automóveis | Hatch, sedã, esportivo | entre-eixos, largura, perfis | Loft + Assembly | Modele carroceria por seções interpoladas com recortes de rodas e cabine; módulos de rodas/vidros. | Rodas no chão, proporções e silhueta reconhecíveis. | Muito alta |
| Caminhões | Carga, utilitário | chassis, eixos, carroceria | Assembly + Panel | Monte chassis, cabine por loft, eixos e módulos de carga. | Eixos alinhados; carroceria ancorada. | Alta |
| Motocicletas | Urbana, esportiva | quadro, rodas, tanque | Sweep + Loft | Gere quadro tubular, suspensão estilizada, tanque por loft e rodas articuladas. | Rodas alinhadas; quadro conectado. | Alta |
| Bicicletas | Urbana, rural | quadro, rodas, guidão | Sweep + Assembly | Varra quadro por tubos; rodas com aros e raios; guidão e pedais com pivôs. | Quadro e rodas conectados; apoio definido. | Alta |
| Barcos | Pesca, remo, veleiro | casco, boca, comprimento | Loft + Assembly | Interpole seções do casco e gere interior/deck; adicione mastro ou remos. | Casco contínuo; linha d'água e encaixes. | Alta |
| Aeronaves | Avião, helicóptero cartoon | fuselagem, asas, rotor | Loft + Assembly | Gere fuselagem por perfis e asas afuniladas; rotor/propulsor com pivô. | Simetria controlada; componentes conectados. | Muito alta |
| Robôs e drones | Industrial, sci-fi | módulos, articulações, braços | Assembly + Bevel | Monte corpo e componentes com sockets e hierarquia de pivôs; parametrizar proporções. | Articulações sem clipping grosseiro; exportação coerente. | Alta |

## Execução

Implemente uma família por PR, valide a aparência e as invariantes, depois amplie presets, LODs e exportação. Use a [fundação técnica](FUNDACAO_TECNICA.md) para critérios comuns, orçamento e regras de compatibilidade. Não disponibilize categorias no catálogo antes de sua implementação e testes.
