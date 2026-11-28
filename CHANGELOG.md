# Changelog

## Não publicado

- Árvores V2: removida referência a variável inexistente na criação de materiais. Preservados materiais facetados, nomes e lados das faces; acrescentada regressão para receitas legadas. Validação de CI e WebGL acompanha a entrega.

- Arbustos V3: perfil orgânico adaptativo/alto detalhe com preenchimento basal e de lacunas, pecíolos, folhas de tesselação adaptativa, sépalas próprias da hortênsia e pigmentação floral. Receitas sem refinamento preservadas; comparação CPU dos seis perfis e testes isolados registrados. Build/WebGL pendentes.

- Arbustos V3 experimentais: seis perfis botânicos e sete políticas de geometria/material; V1 e V2 preservados. Adicionada folhagem híbrida optável em Stylized, Hand Painted e Retro, com atlas RGBA/normal por grupo de galhos e flores no LOD2. Matriz geométrica isolada e prévia dos atlas registradas; build e WebGL pendentes.

- Buxinho V2 experimental: grafo hierárquico multicaules, folhas opostas curvas, sete controles específicos, modo esqueleto e mapas foliares de albedo, normal e roughness. V1 preservada; prévia independente verificada. Build/WebGL e aprovação artística pendentes, custo geométrico acima das metas.

- Pesquisa: diagnóstico do gerador de arbustos, proposta V2 com esqueleto multicaules e políticas de representação por estilo, referências técnicas/botânicas e oito etapas de aceite. Biblioteca HTML em modo claro gerada dos guias, sem mudança de código do aplicativo.

- Documentação: limitações dos sete estilos e da edição automática consolidadas; fila NAT-01 a NAT-26 com prioridades e critérios de aceite no roadmap. Corrigido status dos arbustos e referências ao antigo botão Aplicar. Sem alterações no código ou nova validação de execução.

- Nature Studio: sete estilos por categoria, incluindo Low Poly Faceted, Hand Painted, Toon Fantasy, Voxel e Retro PS1. Opções de design validadas e persistidas separadamente. Edição automática, agrupamento de eventos de geometria, atualização de materiais e preservação da câmera. Versão técnica recolhida, estilos antigos preservados. Sliders com entrada numérica e prévia unificada verificada. Implementação experimental, build e WebGL pendentes.

- Nature Studio: navegação separada Árvores/Arbustos, inspetor tabulado com catálogo de modelos e controles agrupados, visual alinhado à paleta do PolyCraft. Receita de arbustos V1 independente com seis presets e dois estilos; árvores V10 ganham estilo cartoon com volumes lobados, folhas e flores geométricas. Validação de build e visual pendente. Refinadas folhas curvadas e posição da folhagem dos arbustos; verificação isolada registrada.

- V8–V10 experimentais: campo de distância com união suave e surface nets para tronco/raízes/ramos principais; novos controles de envelope de copa, preenchimento e espaçamento; casca fibrosa e intemperismo, iluminação traseira vegetal aproximada. Onze parâmetros versionados e testes adicionados. Raízes alongadas, filtragem de ilhas e UV cilíndrica no tronco baixo refinadas após inspeção. V1–V7 preservadas no código; LOD2 usa sweeps. Verificação isolada documentada; validação integral pendente.

- V7 experimental: sweep orgânico com raízes radiais contínuas e normais sem costura, raios condicionados ao galho pai e copa irregular, casca celular multiescala com albedo/normal/roughness/height e controles de contraforte, torção, escala, fissuras e líquens. V1–V6 preservadas; bifurcações ainda intersectantes. Corrigida ocultação indevida dos controles florais V6 e resposta das fissuras na bétula; foco em tronco/raízes. Evidência isolada e limitações registradas.

- V6 experimental: bake determinístico de corolas e cachos em atlas 4×4, albedo, normal e profundidade; modo híbrido com LODs de cachos baked, fração de corolas ajustável, PNGs dos mapas. Correção de referência fora do escopo no adaptador V2. Receitas V1–V5 preservadas; profundidade ainda não usada em shader. Garganta das corolas fechada, tesselação maior durante bake e preset opcional de florada cheia.

- V5 experimental: flores individuais com atlas RGBA frontal/lateral/botão, corolas tubulares paramétricas de cinco lobos, modo híbrido, cachos com posições e pedicelos próprios, parâmetros de escala e profundidade independentes. Preservadas receitas V1–V4. Batching e vento CPU; bake de atlas de cachos e instancing pendentes.

- Consolidada a pesquisa de vegetação e a proposta de flores volumétricas V5, com fontes, parâmetros, espécies, materiais, experimentos, métricas e diagrama. Expandida a especificação do pomar futuro e integrado o plano ao roadmap. Entrega exclusivamente documental; nenhum algoritmo alterado ou teste de execução novo realizado.

- V4 experimental: quatro presets ornamentais de ipê, estágios de floração, nove parâmetros de variedade, cinco formas de copa, mapas separados de albedo/normal/roughness de casca e atlas de flores. Vento compartilhado com V3; receitas V1–V3 preservadas. Pomares documentados, não implementados. Validação de build e artística pendente.

- V3 experimental de vegetação: substitui copas sólidas por sprays de folhas RGBA em cards curvos, atlas botânico original de quatro variantes, casca procedural, normais de copa, arbustos multihastes e vento parametrizado compartilhado. Mantém receitas V1/V2; permite baixar PNGs. OBJ exporta a pose de repouso, sem MTL/GLB. Validação integral ainda pendente.

- Árvores V2: núcleo geométrico independente, curvas Bézier com afunilamento e alargamento basal, copas lobadas, folhas dobradas, perfis por espécie, LODs reorganizados e seletor V1/V2. Mantida a reprodução das receitas V1. Núcleo compilado isoladamente e prévia externa testada em navegador; build e testes completos ainda pendentes.

- Na branch experimental, adicionado o gerador de árvores frondosas (quatro espécies), PRNG versionado, perfis afunilados, copa deformada, LOD0–2, laboratório isolado e exportação OBJ/receitas JSON. Revisão visual e execução dos testes pendentes; categoria geral de props permanece planejada.

- Documentado o plano de expansão procedural com 138 famílias e composições P0–P4, fichas de implementação, motores compartilhados, ranking, orçamentos LOD e diagramas originais. Integrado ao README e ao roadmap; nenhum gerador novo foi implementado nesta entrega.

- Adicionada a aba **Arquitetura** com anexo lateral em três usos, terraço, três configurações de portão, segundo andar em balanço, alpendre e escada metálica.
- Adicionado térreo comercial com vitrines, toldo e letreiro, além de revestimentos para o térreo, os andares superiores e andares individuais.
- Adicionadas janelas salientes e de canto, venezianas e portas de correr com vãos para as sacadas.
- Adicionadas águas-furtadas, pergolados, caixa d’água, torre de elevador, antenas e letreiro de neon.
- O reenquadramento da câmera considera os novos volumes. O JSON inclui as opções configuradas e as receitas dos presets originais continuam compatíveis.

- Reorganizado o painel em Modelos, Geometria e Aparência, com seções recolhíveis, foco visível, troca de abas por teclado e indicação da paleta em uso.
- Adicionado o menu de categorias e as miniaturas dos quatro modelos. Objetos de cena aparece como categoria planejada.
- Adicionados campos numéricos sincronizados com os controles deslizantes, com validação de limites e de valores inteiros.

- Dividido o HTML original em módulos TypeScript para o gerador 3D, os controles, os dados de configuração e os exportadores. Mantida a revisão r128 do Three.js.
- Transferidas as dependências do navegador para o build local. O projeto agora usa `npm run dev` para desenvolvimento e `npm run build` para publicação estática.
- Adicionadas regressões para a geometria OBJ e para os parâmetros JSON dos quatro presets originais.
- Adicionados estados de acessibilidade aos controles e fechamento do inspetor de shaders via Escape. Corrigidos o recorte das seções recolhidas e a sobreposição de controles em telas estreitas.
- Documentadas as responsabilidades dos módulos, as normas de código e as skills que acompanham o projeto.
