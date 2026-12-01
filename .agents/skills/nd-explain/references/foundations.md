# Fundamentos — nd-explain

Base para o agente, com fontes. Não despejar isto no usuário salvo se pedir.

## W3C COGA — Making Content Usable (fonte primária)

Norma de referência para acessibilidade cognitiva:
<https://www.w3.org/TR/coga-usable/>

8 objetivos; os que este skill implementa em texto:

| Objetivo COGA | Regra no skill |
|---------------|----------------|
| Use clear and understandable content | Palavras comuns; jargão definido na 1ª vez |
| Use clear words / simple tense and voice | Voz ativa, SVO, frases curtas |
| Avoid double negatives or nested clauses | Afirmações diretas; sem subordinação em cascata |
| Use literal language | Sem ironia/idiomatismo; analogia sempre rotulada |
| Keep text succinct | Cortar volume; seções vazias são puladas |
| Provide summary of long documents | TL;DR no topo, sempre |
| Separate each instruction | 1 ação por passo numerado |
| Explain implied content | Pré-requisitos/suposições explícitos antes do passo 1 |
| Ensure processes do not rely on memory | Re-declarar em vez de "como visto acima"; recaps |
| Use white spacing | Blocos curtos, espaço entre seções |
| Help users focus / limit interruptions | Sem digressão; 1 próximo passo |

## BDA — Dyslexia Style Guide (dislexia)

British Dyslexia Association, guia de estilo:
<https://cdn.bdadyslexia.org.uk/uploads/documents/Advice/style-guide/BDA-Style-Guide-2023.pdf>

Aplicável a texto gerado (o que não é font/cor, que não controlamos no terminal):

- Frases **curtas e diretas**; voz ativa; instruções claras.
- Listas com bullets/números **em vez de prosa contínua**.
- Parágrafos curtos; headings regulares em docs longos; sumário se for grande.
- **Nunca CAPS no meio da frase** (dislexos podem ler como letras soltas).
- Evitar itálico em trechos longos; preferir **negrito** para destaque.
- Siglas e abreviações **sempre expandidas no primeiro uso**.
- Fluxogramas/diagramas para procedimentos; imagem apoia o texto.

## Cognitive Load Theory — Sweller (chunking)

- Memória de trabalho processa poucos **chunks** por vez (ordem de ~4, não dezenas).
- **Intrinsic load:** dificuldade do tema (traits, genéricos) — não some.
- **Extraneous load:** jeito ruim de explicar — **é o que o skill corta**.
- **Germane load:** esforço útil para formar schema — exemplos + estrutura ajudam.

Implicação: uma ideia por bloco; não misture 4 eixos (sintaxe + runtime + SemVer + OO)
no mesmo parágrafo.

## TDAH — atenção, memória de trabalho, função executiva

Pesquisa (ex.: Executive Functions and Writing Skills, PMC8957092) implica a
memória de trabalho como gargalo central. Tradução prática:

- **Resposta primeiro** (TL;DR), não preâmbulo — a atenção é capturada no início.
- **Offload de memória de trabalho:** listas, recaps "onde estamos", estado
  externo explícito — o leitor não deve segurar contexto na cabeça.
- **Um próximo passo acionável** — decisão paralisante com 5 pendências.
- Tarefas quebradas em **passos pequenos e verificáveis**.
- Reexplicar com **formato diferente**, não mais longo.
- Reduzir ruído: sem digressão, sem listas de 10 "também importantes".

## Dislexia — princípios de conteúdo

- Estrutura **previsível** (sempre o mesmo esqueleto de seções).
- Evitar paredes; preferir listas e espaçamento visual.
- Exemplos concretos > abstração pura.
- Contraste explícito: "é X" + "**não** é Y" (não depender de inferência).

## Plain language

- Frases e palavras comuns; ordem SVO; voz ativa.
- Público-alvo define o nível; temas técnicos **podem** ser plain (não são "bobos").
- Expandir siglas na 1ª vez; glossário se o doc for longo.

Referências: <https://www.plainlanguage.gov/guidelines/>, WCAG 3.1 (reading level).

## Dual coding — Paivio

- Canal verbal + canal visual/código no **mesmo** conceito.
- Ordem preferida neste skill: **código → bullets → (opcional) analogia rotulada**.

## Chunking na prática (agente)

1. Nomear o chunk ("só a keyword", "só o apply", "só o bound").
2. Fechar o chunk com "o que memorizar".
3. Só então abrir o próximo chunk se o usuário pedir.

## Colisões de conceito (design de linguagens)

Quando duas camadas usam nomes parecidos (`Comparable` vs `compare`):

1. Separar **nome do contrato** (tipo de pack) vs **nome da operação** (função).
2. Mostrar tabela "você escreve → significa".
3. Preferir matching automático a sugar que **repete** o vínculo óbvio.

## O que não fazer com "acadêmico"

- Não listar 12 autores numa resposta de design.
- Se o usuário pedir bases: 3 bullets + 1 link/conceito cada.
- Preferir implicação prática ("por isso cortamos opções") a nome de teoria.
