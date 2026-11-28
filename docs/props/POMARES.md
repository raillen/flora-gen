# Pomar procedural · especificação futura

[Roadmap](../../ROADMAP.md) · [Catálogo](README.md)

**Planejado, sem implementação.** Não adicionar frutos nem categoria disponível nesta etapa. O sistema de florada V4 é um primeiro passo, não o ciclo produtivo completo.

## Famílias iniciais

| Família | Variações | Características |
|---|---|---|
| Macieira | verde, vermelha, ornamental | copa aberta, cachos de flores, frutos por âncora |
| Pereira | verde, amarela | copa vertical, fruto por perfil paramétrico |
| Laranjeira e limoeiro | cítricos | copa densa, flores claras, frutos esféricos/alongados |
| Pessegueiro | flor rosa, fruto maduro | ramos visíveis, copa aberta |
| Mangueira | tropical | copa larga, folhas alongadas, frutos pendentes |
| Jabuticabeira | tropical brasileira | flores e frutos ancorados no tronco e galhos grossos |
| Goiabeira | branca, vermelha | casca descamante e frutos arredondados |
| Figueira | cultivares | folhas lobadas, frutos em posições específicas |
| Cerejeira frutífera | vermelha, escura | flores e frutos em agrupamentos |
| Abacateiro | cultivares | copa larga e frutos de perfis variados |
| Romãzeira | ornamental e frutífera | flores intensas e frutos com cálice característico |

## Contrato futuro

- Criar perfil botânico e gerador de pomar separado, reaproveitando atlas, ramos, conectores e vento. Versionar receitas.
- Fenologia explícita, sem vincular rigidamente a estação: repouso, brotação, botões, floração, vingamento, frutos verdes, amadurecimento, colheita e pós-colheita. Estágios são controles artísticos, não previsões agronômicas.
- Parâmetros: cultivar, idade, tamanho do fruto, carga, maturação, distribuição, cor, poda, altura do tronco, formato da copa e espaçamento entre árvores.
- Reservar âncoras estáveis por seed; flores se transformam em frutos nos mesmos pontos quando apropriado à espécie. Jabuticabeira exige âncoras caulifloras; cítricos e outras espécies podem reter folhas durante a florada.
- Frutos próximos: geometria de revolução ou loft e materiais; longe: cards ou instâncias. Vento deve transportar frutos com o galho, sem vibração excessiva. Exportar GLB estático primeiro, com metadados opcionais de colheita.

## Critério de início

Aprovar visualmente árvore e florada V4 antes de iniciar. Testar uma macieira de referência em cada estágio, depois generalizar. Colheita, física e simulação de crescimento ficam fora da primeira entrega.

Reaproveitar os motores de corola e âncoras da [proposta floral](FLORES_VOLUMETRICAS.md), sem iniciar o módulo antes de aprovação da vegetação. O catálogo de pesquisa está em [PESQUISA_VEGETACAO.md](PESQUISA_VEGETACAO.md).
