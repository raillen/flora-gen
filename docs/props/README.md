# Catálogo de expansão procedural do PolyCraft

[README principal](../../README.md) · [Roadmap](../../ROADMAP.md)

Plano de expansão além de casas e prédios, consolidado da análise de 27/11/2026. **138 famílias e composições planejadas**, não assets já entregues. Variantes podem gerar muitos presets. A ordem é uma proposta estratégica baseada em reutilização, impacto visual e complexidade, não pesquisa de mercado.

## Documentos

| Prioridade | Famílias | Guia | Objetivo |
|---|---:|---|---|
| P0 | 18 | [Essenciais](P0_ESSENCIAIS.md) | Natureza básica e infraestrutura |
| P1 | 34 | [Alta reutilização](P1_ALTA.md) | Mobiliário urbano, utilitários, vegetação complementar |
| P2 | 51 | [Temáticos](P2_TEMATICOS.md) | Interiores, agricultura, fantasia, indústria |
| P3 | 20 | [Complexos](P3_COMPLEXOS.md) | Terrenos, água, transportes e mecanismos |
| P4 | 15 | [Ambientes](P4_AMBIENTES.md) | Composição de mundos |
| **Total** | **138** | | |

- [Fundação técnica](FUNDACAO_TECNICA.md): motores, contrato de assets, sementes, conectores, LODs, materiais, testes, arquitetura e prompt de implementação.
- [Referências visuais](REFERENCIAS_VISUAIS.md): direção artística, miniaturas existentes, diagramas originais e fontes externas.

```mermaid
pie showData
    title Distribuição das famílias planejadas
    "P0 · Essencial" : 18
    "P1 · Alta" : 34
    "P2 · Intermediária" : 51
    "P3 · Complexa" : 20
    "P4 · Ambientes" : 15
```

## Primeiras 25 famílias: fila artística e técnica

Notas subjetivas de 0 a 10. Pontuação = utilidade × 0,40 + impacto × 0,35 + facilidade × 0,25. A ordem abaixo é deliberada e não uma ordenação estrita por nota; árvores primeiro validam o motor orgânico. Algumas entradas agrupam famílias do catálogo.

| Ordem | Gerador | Utilidade | Impacto | Facilidade | Nota |
|---:|---|---:|---:|---:|---:|
| 1 | Árvores frondosas | 10 | 10 | 8 | 9,50 |
| 2 | Coníferas | 10 | 9 | 9 | 9,40 |
| 3 | Pedras e rochas | 10 | 8 | 10 | 9,30 |
| 4 | Arbustos | 10 | 9 | 10 | 9,65 |
| 5 | Flores | 9 | 9 | 8 | 8,75 |
| 6 | Gramíneas | 10 | 8 | 9 | 9,05 |
| 7 | Vasos e jardineiras | 9 | 9 | 10 | 9,25 |
| 8 | Cercas e portões | 10 | 9 | 9 | 9,40 |
| 9 | Muros modulares | 10 | 9 | 9 | 9,40 |
| 10 | Caixas | 10 | 8 | 10 | 9,30 |
| 11 | Barris | 10 | 8 | 10 | 9,30 |
| 12 | Postes e lanternas | 10 | 9 | 8 | 9,15 |
| 13 | Bancos | 9 | 8 | 9 | 8,65 |
| 14 | Calçadas | 10 | 9 | 8 | 9,15 |
| 15 | Ruas modulares | 10 | 10 | 6 | 9,00 |
| 16 | Escadas e rampas | 10 | 8 | 9 | 9,05 |
| 17 | Mesas | 9 | 8 | 9 | 8,65 |
| 18 | Cadeiras | 9 | 8 | 8 | 8,40 |
| 19 | Placas e letreiros | 9 | 9 | 9 | 9,00 |
| 20 | Garrafas e frascos | 9 | 8 | 10 | 8,90 |
| 21 | Cogumelos | 8 | 9 | 10 | 8,85 |
| 22 | Baús | 9 | 8 | 8 | 8,40 |
| 23 | Palmeiras | 8 | 9 | 8 | 8,35 |
| 24 | Toldos e barracas | 9 | 9 | 7 | 8,50 |
| 25 | Fontes e poços | 8 | 9 | 7 | 8,10 |

## Ondas de entrega

1. Fundação mínima: contrato, seed, materiais, conectores e motores necessários.
2. Natureza essencial: árvores, coníferas, pedras, arbustos, flores e gramíneas.
3. Props universais: vasos, caixas, barris, garrafas, cestos e baús.
4. Infraestrutura: cercas, portões, muros, calçadas, ruas, escadas, postes e bancos.
5. Mobiliário e decoração: mesas, cadeiras, armários, estantes e luminárias.
6. Kits temáticos: medieval, rural, industrial, moderno e fantasia.
7. Ambientes naturais: terrenos, rios, lagos, penhascos e biomas.
8. Assets complexos: pontes, veículos, mecanismos.
9. Composição de mundos: jardins, florestas, fazendas, vilas, cidades e dioramas.

Prioridade não é cronograma nem dependência rígida. Pequenos props P1 podem entrar antes da infraestrutura P0 mais complexa, caso reutilizem motores já entregues. Não marcar famílias como disponíveis até que geração, UI, testes e exportação estejam validados. Registre status de entrega no roadmap e no changelog, não em cópias divergentes.

## Primeira entrega recomendada

Criar uma árvore frondosa com qualidade de referência, preservando o gerador arquitetônico. Validar a forma e as imagens reais, então parametrizar espécies e LODs. Integrar o catálogo sem misturar o estado de receitas de edifícios com o de outros assets. Seguir AGENTS.md. O primeiro PR deve ser pequeno e reversível.

## Pesquisa especializada de vegetação

- [Pesquisa de vegetação](PESQUISA_VEGETACAO.md): técnicas, espécies, parâmetros, materiais, vento, LOD e fontes.
- [Flores volumétricas](FLORES_VOLUMETRICAS.md): comparação de cards dobrados, corolas 3D e billboard clouds; experimentos V5.
- [Pomar](POMARES.md): especificação futura, sem frutificação implementada.
- [Entrega experimental](ENTREGA_ARVORES.md): evidências e limitações das versões V1–V10 e da prévia de estilos.

- [Nature Studio: cartoon e arbustos](CARTOON_E_ARBUSTOS.md): referências de jogos, interface, contratos e limitações dos sete estilos.
- [Consolidação do Nature Studio](../../ROADMAP.md#consolidação-do-nature-studio): pendências priorizadas antes de retomar a expansão.
- [Pesquisa de arbustos V2](PESQUISA_ARBUSTOS.md): estrutura, perfis botânicos, sete estilos, parâmetros e plano de implementação.
- [Biblioteca HTML](../pesquisa/index.html): leitura integrada dos guias e gráficos.
