# Entrega experimental: árvores frondosas P0

[Índice](README.md) · [Fundação técnica](FUNDACAO_TECNICA.md) · [Roadmap](../../ROADMAP.md)

Branch: `feat/p0-procedural-props`. Primeira família da fila. O protótipo implementa um contrato específico para árvores que pode ser extraído quando uma segunda família o exigir. Não altera o catálogo de edifícios nem seus geradores.

## Implementado

- Receitas v1 validadas na borda, PRNG FNV-1a/Mulberry32 e sub-seeds por tronco, galho, raiz e copa.
- Quatro perfis de árvore (carvalho, salgueiro, bordo, bétula), galhos hierárquicos por curvas e tubos fechados com taper; copas facetadas deformadas, raízes, estação/idade/saúde, três LODs. Inverno e árvore morta não geram folhagem.
- Metadados: limites, dimensões, pivô, conector de chão, limites de colisão aproximados e slots de material. Até quatro meshes agrupadas por material.
- Laboratório `?props=trees`: seleção de espécie, seed, controles, vistas, órbita, métricas, importação e exportação JSON e exportação OBJ com UV e normais. Sem GLB/MTL nesta etapa.

## Revisão

O objetivo é validar o carvalho como referência antes de avançar para outras famílias. Os demais perfis são protótipos para comparar silhueta, não modelos botânicos completos. Faltam folhas individuais, frutos, vento, casca texturizada, outros estilos, GLB e integração plena ao catálogo. O LOD2 usa subconjuntos de galhos/copas, a validar em vista distante.

1. `npm ci`, `npm test`, `npm run build`.
2. `npm run dev` e abra o laboratório. Renderize o carvalho nas seeds PC-OAK-001 a PC-OAK-005, frente, lado, costas, topo e três quartos. Teste jovem/adulta/antiga, inverno/verão e saúde. Compare LODs com câmera e luz fixas.
3. Verifique ausência de galhos desconectados, copas flutuantes, superfícies invertidas e descontinuidades; confirme diferenças das quatro espécies. Meça tempo de geração e draw calls no hardware de destino.
4. Exporte OBJ, reimporte em ferramenta 3D e confirme UVs/normais; teste export/import JSON e restauração da seed. Verifique os quatro presets de edifícios no editor original.
5. Após revisão visual, decidir sobre integração de catálogo e GLB. Não marcar árvores concluídas antes de evidência. Coníferas e pedras são as próximas famílias na ordem do índice.

## Evidência e limites

A implementação e os testes foram adicionados na branch. A execução local não foi possível devido à ausência de acesso de rede para clonar o repositório/instalar dependências. Não há capturas reais nem aprovação artística ainda. Os orçamentos de LOD e critérios geométricos estão cobertos por testes propostos; seus resultados precisam ser executados e registrados.

## Iteração V2

Novas receitas usam generatorVersion 2; as receitas V1 continuam no caminho original. A V2 centraliza geometria em `tree-mesh-v2.ts` sem dependência de DOM ou Three.js. A integração transforma arrays de posição/UV/índices em BufferGeometry. Troncos usam curvas cúbicas, taper e alargamento basal; copas usam superfícies lobadas e o salgueiro possui volumes afunilados pendentes. Folhas dobradas são integradas às malhas por material no LOD0. Os LODs preservam os galhos primários e reduzem anéis, ramos secundários e folhas. O seletor Gerador alterna V1/V2 para comparar uma mesma seed.

O núcleo foi compilado localmente com TypeScript estrito. Uma matriz de 720 combinações (4 espécies × 4 estações × 3 condições × 3 LODs × 5 seeds) foi exercitada isoladamente, e um HTML de prévia independente foi renderizado em Chromium. Esse HTML usa o mesmo núcleo, não o renderer Three.js; as capturas são referências geométricas, não validação do aplicativo completo. O ambiente continua sem acesso ao registro npm; npm test, npm run build, reimportação OBJ e testes WebGL do editor estão pendentes. Não considerar a família concluída. Faltam, entre outros, maior refinamento botânico, texturas de casca, vento e GLB.
