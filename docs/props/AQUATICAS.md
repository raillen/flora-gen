# Plantas aquáticas · Pesquisa e especificação V1

Branch experimental: feat/aquatic-plants. Base: 1f3627be203efc6e09735ea2795e38a2e7359513. Pesquisa em 28/11/2026. O objetivo é um gerador artístico de assets 3D, não um simulador de ecologia ou guia de cultivo.

## Classificação e referências
O USGS e a UF/IFAS distinguem macrófitas emergentes, enraizadas com folhas flutuantes, submersas e livres flutuantes. O pivô é a linha d’água (Y=0); órgãos submersos ficam em Y negativo. O nível d’água de prévia não integra a geometria exportável.

| Modelo V1 | Táxon de referência | Hábito | Característica implementada |
|---|---|---|---|
| Ninfeia | Nymphaea lotus | Folhas flutuantes, enraizada | disco recortado, pecíolo, flor radial |
| Vitória-régia | Victoria amazonica | Folhas flutuantes, enraizada | disco grande, borda elevada, nervuras inferiores radiais simplificadas, flor |
| Lótus | Nelumbo nucifera | Emergente | folhas peltadas sem recorte, pecíolos e flor elevada |
| Aguapé | Pontederia crassipes (sin. Eichhornia crassipes) | Livre flutuante | roseta, pecíolos inflados, raízes pendentes, espiga lilás simplificada |
| Lentilha-d’água | Lemna minor | Livre flutuante | frondes pequenas elípticas, raiz individual em LOD0/1 |
| Taboa | Typha latifolia | Emergente | lâminas em fita, hastes e espiga cilíndrica |
| Mil-folhas aquático | Myriophyllum spicatum | Submersa | haste, verticilos e divisões laterais simplificadas |

### Evidência botânica (não são limites do editor)
- Kew descreve Nymphaea lotus com folhas de 10–32 × 11–28 cm, flores de 10–18 cm e cerca de 20 pétalas. A V1 aproxima a forma, sem replicar a contagem exata.
- Kew descreve Victoria amazonica com folhas que podem chegar a 3 m, margem levantada e face inferior reforçada por nervuras; flores passam de branco a rosa. A V1 não simula estágios reais de mudança de cor.
- NC State descreve folhas de Nelumbo nucifera de aproximadamente 45–90 cm de largura, pecíolo central e flores acima d’água.
- USGS descreve o aguapé com cerca de 6–8 folhas por roseta, folhas de 12–15 cm, flor de 4–6 cm e seis lobos; lobo superior com mancha amarela/azul. V1 representa a mancha em textura.
- Kew descreve Lemna minor com frondes geralmente de 1–8 mm. O preset tem várias frondes, não uma planta gigantesca.
- NC State descreve a inflorescência cilíndrica da taboa e as folhas finas verticiladas do mil-folhas aquático. Algumas espécies são invasoras em regiões onde foram introduzidas; aqui são somente modelos virtuais.

## Texturas originais
![Referência de texturas gerada para a pesquisa](../../src/assets/aquatic/generated-atlas.webp)

Atlas de referência produzido por geração de imagem no chat; versão reduzida 192 × 128 arquivada (seis amostras de 64 × 64). As texturas de produção são SVGs procedurais originais, rasterizados em CanvasTexture de 512 × 512 antes da renderização: radial, quilt, parallel, petal e eye. São mapas de cor, sem normal/roughness separado. Não foram copiadas fotos das fontes. A cor foliar/floral é personalizável e multiplica a textura. O mapa eye da mancha floral usa cor própria.

## Arquitetura e controles
- src/model/assets/aquatic.ts: presets, limites, contrato e validação de receitas V1.
- src/generators/vegetation/aquatic-asset.ts: geração Three.js determinística, malhas por órgão, UVs, normais, metadados e descarte. Até sete grupos de materiais; nenhum atlas externo de terceiros.
- src/rendering/vegetation/aquatic-textures.ts: rasterização das texturas SVG.
- src/ui/vegetation/aquatic-lab.ts: integração com o shell Flora Gen, catálogo, quatro abas, seed, LOD, edição ao vivo, câmera e exportação.
- Plano de água sem exportação, coordenadas em metros e conectores waterline/substrate. OBJ geométrico, JSON, GLB e apresentação HTML reutilizam o exportador existente.
- LOD reduz tesselação e quantidade de órgãos; não é ainda um sistema de seleção por distância. Sem vento/correnteza, raízes complexas, transições de LOD ou caustics na V1.

| Controle | Intervalo artístico |
|---|---|
| Diâmetro conjunto | 0,01–8 m |
| Altura | 0,005–4 m |
| Profundidade / raízes | 0,005–3 m |
| Quantidade | 1–80 |
| Folha | 0,003–3 m |
| Curvatura e florada | 0–1 |
| Flor | 0,003–0,8 m |
| Cor | hexadecimal RGB |

## Performance e critérios de aceite
LOD0/1/2 devem ter contagens decrescentes no preset padrão. Batching por material reduz chamadas sem impedir exportação. Medir tempo de geração p50/p95, memória, chamadas reais, FPS, custo de shader e exportação no dispositivo de referência; nenhum FPS foi medido nesta entrega. Metas propostas iniciais: p95 de geração abaixo de 100 ms para presets comuns, frame de 16,7 ms em desktop e 33,3 ms em mobile; ajustar após medir. A suíte testa determinismo, receitas, atributos finitos, LODs, OBJ, pivô e espécies. Validação gráfica WebGL e reimportação GLB específicas ainda pendentes.

## Próximos passos
AQU-02: baseline de sete espécies em vistas superior/lateral/submersa; inspeção da margem, nervuras e florada; benchmark com 1/10/100 plantas. AQU-03: nervuras ramificadas na Victoria, rizoma, raízes penadas, botões, fruto do lótus e estágios fenológicos, correnteza hierárquica GPU, perfis de material (normal/roughness/transmissão), LOD por distância. AQU-04: Pistia stratiotes (roseta nervurada), Salvinia, Sagittaria, Vallisneria, Anubias, elódea, papiro e distribuição de colônias com espaçamento. Não introduzir estilos que não tenham comportamento visual comprovado.

## Fontes consultadas
- USGS, classificação de macrófitas: https://pubs.usgs.gov/twri/twri5a4/pdf/TWRI_5-A4.pdf
- UF/IFAS, classificação e morfologia: https://ask.ifas.ufl.edu/publication/FA251
- Kew, Nymphaea lotus: https://powo.science.kew.org/taxon/urn%3Alsid%3Aipni.org%3Anames%3A605604-1/general-information
- Kew, Victoria amazonica: https://www.kew.org/plants/giant-waterlily
- NC State, Nelumbo: https://plants.ces.ncsu.edu/plants/nelumbo-nucifera/
- USGS, aguapé: https://nas.er.usgs.gov/queries/FactSheet.aspx?SpeciesID=1130
- Kew, Lemna minor: https://powo.science.kew.org/taxon/urn%3Alsid%3Aipni.org%3Anames%3A526194-1/general-information
- NC State, Typha: https://plants.ces.ncsu.edu/plants/typha-latifolia/common-name/common-cattail/
- NC State, Myriophyllum: https://plants.ces.ncsu.edu/plants/myriophyllum-spicatum/common-name/spike-watermilfoil/
- UF/IFAS, Pistia: https://plant-directory.ifas.ufl.edu/plant-directory/pistia-stratiotes/

## Iteração V2 · refinamento visual

A V2 preserva V1 e adiciona borda de altura configurável, rede inferior simplificada de nervuras radiais e reticuladas, flores em camadas com curvatura e estames, receptáculo cônico do lótus, raízes laterais finas do aguapé, controles de rugosidade e mapas normais derivados dos mapas de cor (aproximação, não PBR escaneado). A geometria continua agrupada por material. Fontes: [Kew Victoria amazonica](https://www.kew.org/plants/giant-waterlily), [Gigantic floating leaves occupy a large surface area at an economical material cost](https://pmc.ncbi.nlm.nih.gov/articles/PMC8827653/), [USGS Nelumbo nucifera](https://nas.er.usgs.gov/Queries/FactSheet.aspx?SpeciesID=244). Prévia HTML gerada pelo CI. Vento/correnteza e benchmarks pendentes.

## Lagoa procedural · composição

A água usa plano horizontal de 64 × 64 segmentos, com ondas senoidais na GPU, Fresnel aproximado e ondulações de superfície; sem render target, simulação hidrodinâmica ou reflexão real. PBR, Toon, Comic, Clay, Gooch e Holograma compartilham seleção de composição. Os shaders de planta reutilizam fontes da suíte, sem passe de contorno nesta iteração; são temporários durante render. A lagoa não integra a receita nem exportação. Amplitude máxima de deslocamento 8 mm, limitada proporcionalmente ao tamanho da lagoa. A animação para com agitação/velocidade zero ou ao ocultar a água, respeitando preferência de movimento reduzido no padrão. Fonte técnica: https://threejs.org/docs/pages/ShaderMaterial.html. Validação visual e benchmarks pendentes.

## Composição de lagoa V1

Contrato `flora-gen-aquatic-layout` versão 1: até oito receitas independentes, identificadores únicos, posição X/Z ±12 m, rotação 0–360°, escala .25–3, seleção e orçamento total de 600 mil triângulos. O plano aumenta para acomodar exemplares. Nós de apresentação clonam a hierarquia, compartilhando buffers e materiais, sem modificar o grupo de origem usado nas exportações. O amostrador CPU replica as três ondas do shader; apenas espécies livres flutuantes recebem deslocamento vertical. Não há colisão, inclinação física, reflexão de objetos nem distribuição automática; configurações da água e shader não fazem parte deste JSON de layout. Validação gráfica e benchmark pendentes.

## Composição V2 · edição e aparência

O modo mover seleciona malhas por raycast, desloca no plano Y=0 com offset de seleção, captura o ponteiro e cancela com Esc. A geometria não é reconstruída durante o arraste; apenas a posição do nó visual muda. O enquadramento e orçamento permanecem limitados. O layout V2 inclui aparência (água, shader, visibilidade, noite), valida limites e preserva leitura V1. Não salva a câmera nem estado transitório de interação. A validação manual de toque/mouse e WebGL permanece pendente.

## Óptica e dinâmica da lagoa

Reflexão real planar: renderização da cena por câmera espelhada no plano Y=0, projeção oblíqua para excluir objetos submersos, distorção UV por ondas e Fresnel. O alvo é 256/512/1024 px no maior lado com atualização animada limitada a 15/30/60 Hz respectivamente; em interação estática a atualização é imediata. Desligado elimina o passe extra. Sem reflexão volumétrica, refração física ou ray tracing. Cáusticas são aproximação procedural de focos luminosos projetados em coordenadas mundiais sobre fundo e partes submersas, com atenuação por profundidade/noite. Movimento usa deformação de vértices nos materiais exclusivos de prévia, fixa a base dos órgãos enraizados e inclina flutuantes pelo gradiente da onda. Correnteza advecta fase das ondas e padrões luminosos, produz flexão direcional com oscilação (sem simulação de transporte de plantas). Normais e mapas de sombras ainda são aproximações da malha estática. Efeitos não alteram exportação nem receita botânica. Configurações opcionais em layout V2, compatível com arquivos anteriores. Referência: https://threejs.org/docs/pages/Reflector.html. Sem benchmark ou verificação gráfica comprovados nesta etapa.
