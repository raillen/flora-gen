# P2 · Temáticos e especializados

[Índice](README.md) · [Roadmap](../../ROADMAP.md) · [Fundação técnica](FUNDACAO_TECNICA.md)

**Estado: planejado.** Cada linha é uma ficha técnica; os parâmetros, algoritmos e verificações são propostas, não recursos implementados. Use os motores reutilizáveis e preserve o contrato de assets.

| Gerador | Variantes | Parâmetros | Motores | Como desenvolver | Aceitação específica | Complexidade estimada |
|---|---|---|---|---|---|---|
| Mesas | Jantar, escritório, café, medieval | tampo, pés, perfil, dimensões | Panel + Bevel | Extrude tampo chanfrado e monte pés/travessas por pontos de apoio; ofereça perfis redondos e retangulares. | Tampo nivelado e superfície de suporte; pés no chão. | Baixa |
| Cadeiras | Moderna, clássica, rústica | assento, encosto, braços, pés | Loft + Panel | Gere assento, encosto curvo e estrutura por perfis; conecte braços aos suportes. | Sem peças soltas; altura de assento coerente. | Média |
| Bancos e banquetas | Bar, cozinha, oficina | altura, assento, base | Revolution + Panel | Gere base de pés ou pedestal; adicione assento e apoio para pés. | Apoio estável; assento horizontal. | Baixa |
| Sofás | Poltrona, dois lugares, modular | módulos, almofadas, braços | Loft + Assembly | Modele almofadas por seções arredondadas, base e encosto; use encaixes laterais e módulos de canto. | Sem frestas grandes; junções modulares e silhueta macia. | Média |
| Camas | Solteiro, casal, beliche | estrutura, colchão, travesseiro | Panel + Loft | Construa armação e cabeceira, colchão arredondado, tecido e travesseiros; no beliche use escada e guarda-corpo. | Colchão apoiado; módulos sem sobreposição. | Média |
| Estantes | Livros, comércio, industrial | prateleiras, divisórias, módulos | Panel + Assembly | Divida volume em células, extrude laterais e prateleiras; exponha suporte por nível. | Prateleiras alinhadas; objetos cabem nos nichos. | Baixa |
| Armários | Roupeiro, cozinha, depósito | portas, gavetas, puxadores | Panel + Assembly | Gere carcaça oca, divisórias, folhas e gavetas com pivôs e eixos de curso. | Portas e gavetas abrem sem atravessar carcaça. | Média |
| Cômodas | Moderna, antiga, rústica | gavetas, pés, ornamentos | Panel + Bevel | Divida frente em níveis de gavetas, modele guias e puxadores; faça tampo e pés. | Folgas constantes; curso de gavetas. | Baixa |
| Balcões | Cozinha, loja, recepção | tampo, módulos, acabamento | Panel + Assembly | Monte bases modulares e tampo com recortes; cantos compartilhados e superfícies de suporte. | Tampo contínuo; encaixes corretos. | Média |
| Luminárias | Mesa, piso, teto | cúpula, haste, base | Revolution + Sweep | Revolucione cúpula oca e base; varra haste ou cabo; separe emissivo. | Lâmpada dentro da cúpula; âncora de teto ou solo. | Média |
| Tapetes | Redondo, retangular, ornamental | contorno, padrão, franjas | Fabric + Tiling | Triangule contorno e aplique ondulação mínima; gere padrão e franjas na borda. | Sem z-fighting com piso; bordas coerentes. | Baixa |
| Cortinas | Simples, dupla, ondulada | dobras, comprimento, abertura | Fabric + Sweep | Use superfície parametrizada por sinusóides amortecidas e largura variável; monte trilho e tecido. | Dobras sem auto-interseção; encaixe no trilho. | Média |
| Quadros e espelhos | Clássico, moderno | moldura, proporção, textura | Panel + Bevel | Extrude moldura com abertura; insira painel e slot de imagem/reflexo. | Fixação de parede; moldura não cobre conteúdo. | Baixa |
| Livros | Individual, pilha, aberto | dimensões, páginas, capa | Panel + Loft | Crie capas, lombada e bloco de páginas; aberto usa duas superfícies curvas. | Páginas dentro da capa; pilhas estáveis. | Baixa |
| Almofadas | Quadrada, redonda, decorativa | volume, costuras, deformação | Loft + Fabric | Gere superfície inflada por seções, com cantos e costura periférica. | Silhueta macia; sem normais invertidas. | Média |
| Eletrodomésticos | Geladeira, fogão, micro-ondas | compartimentos, portas, controles | Panel + Assembly | Construa carcaça chanfrada, cavidades simplificadas, portas e painel de controles. | Portas com pivô; escala e tipo reconhecíveis. | Média |
| Plantações | Trigo, milho, arroz | altura, maturação, distribuição | Botanical + Scattering | Defina estágios de crescimento; gere caules, folhas e espigas; distribua em linhas com jitter limitado. | Mesmo seed mantém posição ao crescer; sem plantas sobre caminhos. | Média |
| Hortaliças | Alface, repolho, cenoura | folhas, raízes, volume | Botanical + Loft | Gere rosetas de folhas ou raízes afuniladas por perfis; modele estágios de crescimento. | Raízes no solo; diferenciação por espécie. | Média |
| Frutas | Maçã, pera, laranja, banana | perfil, deformação, tamanho | Revolution + Loft | Use perfis específicos; banana por sweep curvo; acrescente pedúnculo. | Silhueta reconhecível; encaixe em galho ou cesto. | Baixa |
| Árvores frutíferas | Macieira, laranjeira, pessegueiro | copa, fruto, densidade | Branching + Botanical | Reutilize árvore P0 e selecione âncoras em galhos; instancie frutos conforme maturação. | Frutos presos, não flutuantes; distribuição coerente. | Média |
| Abóboras | Pequena, gigante, ornamental | nervuras, curvatura, tamanho | Revolution + Deformation | Gere perfil lobulado radialmente, caule curvo e variação de cor. | Nervuras contínuas; base apoiada. | Baixa |
| Canteiros | Terra, madeira, pedra | planta, subdivisão, bordas | Panel + Tiling | Extrude bordas, preencha solo e distribua pontos de plantio em grade. | Solo dentro dos limites; plantas em suportes válidos. | Baixa |
| Fardos de feno | Cilíndrico, retangular | dimensões, amarração, textura | Revolution + Bevel | Gere volume chanfrado ou cilíndrico; aplique fibras por textura e cintas. | Amarras seguem forma; empilhamento. | Baixa |
| Espantalhos | Rústico, cartoon | estrutura, roupa, chapéu | Assembly + Fabric | Monte suporte cruzado, roupas simples e cabeça estilizada; use pivôs nos braços. | Elementos apoiados na estrutura; base no terreno. | Média |
| Poços | Madeira, pedra, medieval | diâmetro, cobertura, manivela | Revolution + Panel | Gere anel oco e cobertura apoiada; monte eixo, corda e balde. | Balde dentro do vão; cobertura apoiada. | Média |
| Bebedouros | Pedra, madeira, metal | comprimento, volume, profundidade | Loft + Panel | Gere cavidade com espessura e superfície de água; adicione suportes. | Água contida; borda e fundo reais. | Baixa |
| Carroças | Carga, fazenda, medieval | rodas, chassis, carroceria | Assembly + Revolution | Monte chassis e carroceria; rodas por perfil e raios, eixo e engate. | Rodas alinhadas ao eixo; carga apoiada. | Alta |
| Moinhos | Vento, água | pás, eixo, estrutura | Assembly + Panel | Gere suporte e rotor com pás parametrizadas; eixo separado com pivô. | Rotor gira livremente; base apoiada. | Alta |
| Tochas e lanternas | Parede, pedestal, suspensa | suporte, chama, estrutura | Revolution + Sweep | Gere suporte e recipiente; chama por malha emissiva ou animação opcional. | Chama ancorada; exportação estática viável. | Média |
| Barracas de mercado | Madeira, tecido, pedra | toldo, balcão, mercadorias | Panel + Fabric | Monte estrutura, tecido tensionado e balcão com âncoras de exposição. | Entrada e circulação livres; cobertura apoiada. | Média |
| Placas medievais | Taverna, loja, guilda | moldura, corrente, símbolo | Panel + Sweep | Extrude placa estilizada, suporte e corrente; símbolo por textura. | Corrente liga suporte e placa; frente legível. | Baixa |
| Pilares | Dórico, rústico, fantasia | seção, base, capitel | Revolution + Loft | Gere perfil segmentado de base, fuste e capitel; nervuras opcionais. | Altura e seção de conexão exatas. | Média |
| Arcos | Pedra, madeira, ornamental | raio, segmentos, espessura | Sweep + Tiling | Gere anel segmentado com juntas radiais, pilares ou encaixes laterais. | Vão livre; segmentos adjacentes sem falhas. | Média |
| Ruínas | Muros, pilares, arcos quebrados | fratura, erosão, vegetação | Fracture + Panel | Parta dos módulos íntegros; recorte regiões por perfis controlados; adicione detritos com limites. | Fraturas plausíveis; sem triângulos degenerados. | Alta |
| Cristais | Natural, mágico, mineral | facetas, crescimento, agrupamento | Rock + Scattering | Gere prismas facetados com terminais piramidais; agrupe por âncoras radiais. | Cristais apoiados; faces e cores controladas. | Baixa |
| Altares | Pedra, madeira, mágico | base, níveis, ornamento | Panel + Revolution | Monte camadas chanfradas, nichos e encaixe de objeto central. | Camadas apoiadas; superfície de suporte. | Média |
| Lápides | Simples, ornamental, antiga | silhueta, inscrição, desgaste | Bevel + Fracture | Extrude contorno, desgaste controlado em bordas e inscrição por textura. | Base fixada; inscrição legível. | Baixa |
| Bandeiras e estandartes | Reino, facção, comércio | contorno, tecido, símbolo | Fabric + Sweep | Modele tecido deformável preso a haste; UV para emblema e vento opcional. | Borda presa; emblema sem distorção excessiva. | Média |
| Fogueiras | Acampamento, lareira, ritual | lenha, pedras, chama | Scattering + Assembly | Distribua lenha e pedras em anel; chama separada com emissão e animação opcional. | Sem chama flutuante; versão estática exportável. | Média |
| Pontes rústicas | Madeira, corda, pedra | vão, largura, suportes | Sweep + Tiling | Amostre caminho do tabuleiro; distribua tábuas, suportes e corrimão. | Extremidades conectadas; piso contínuo. | Média |
| Tendas | Acampamento, comércio, militar | estrutura, tecido, abertura | Fabric + Assembly | Gere armação e painéis de tecido tensionados por âncoras; abertura e estacas. | Entrada livre; tecido ligado aos suportes. | Média |
| Máquinas de venda | Bebida, alimento | compartimentos, botões, vitrine | Panel + Assembly | Modele carcaça com vitrine rebaixada, prateleiras e painel; instancie produtos. | Produtos dentro; painel acessível. | Média |
| Expositores | Prateleira, vitrine, gôndola | divisões, dimensões, produtos | Panel + Assembly | Crie módulos de prateleiras e vidro opcional; âncoras de mercadorias. | Suportes válidos; encaixe com módulo vizinho. | Média |
| Letreiros | Neon, luminoso, clássico | texto, moldura, emissão | Sweep + Panel | Modele caixa ou curvas de letras, material emissivo e encaixe de parede. | Texto legível; sem emissão obrigatória no OBJ. | Média |
| Tubulações | Reta, curva, derivação | raio, conexões, trajetórias | Sweep + Assembly | Varra tubos com espessura; gere cotovelos, T e flanges; conectores com diâmetro. | Sem descontinuidade; juntas compatíveis. | Média |
| Dutos de ventilação | Circular, retangular | seção, cotovelos, grelha | Sweep + Panel | Varra seção ao longo de caminho; grelha terminal e flanges de união. | Seção preservada; encaixes alinhados. | Média |
| Tanques | Cilíndrico, industrial | volume, suportes, conexões | Revolution + Assembly | Gere corpo e tampas por perfil, pés e bocais; escada opcional. | Base estável; bocais conectados. | Média |
| Transformadores | Urbano, industrial | corpo, isoladores, cabos | Panel + Revolution | Modele caixa, aletas de refrigeração, isoladores e cabos por sweep. | Isoladores sobre suportes; cabos ancorados. | Média |
| Equipamentos de climatização | HVAC, ventilador | carcaça, grelha, hélice | Panel + Assembly | Extraia padrões de roof.ts/roof-details.ts; modele grelha, carcaça e rotor com pivô. | Hélice não atravessa carcaça; âncora de instalação. | Média |
| Andaimes | Construção, manutenção | módulos, travessas, plataformas | Tiling + Assembly | Monte módulos tubulares, diagonais e plataformas; conectores em grade. | Sem diagonais soltas; empilhamento consistente. | Média |
| Barreiras | Trânsito, construção, segurança | comprimento, apoio, sinalização | Panel + Bevel | Gere perfil modular e bases, faixas por textura e conectores laterais. | Apoio no chão; alinhamento em sequência. | Baixa |

## Execução

Implemente uma família por PR, valide a aparência e as invariantes, depois amplie presets, LODs e exportação. Use a [fundação técnica](FUNDACAO_TECNICA.md) para critérios comuns, orçamento e regras de compatibilidade. Não disponibilize categorias no catálogo antes de sua implementação e testes.
