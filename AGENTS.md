# Flora Gen

## Antes de implementar

1. Leia o [README](README.md) (mapa do código, comandos e direção das dependências).
2. Leia o [roadmap](ROADMAP.md) (estado atual, pendências e zona de módulos realocados) e as entradas relevantes do [changelog](CHANGELOG.md).
3. Consulte as skills da tarefa e siga as regras deste arquivo. Confira o comportamento atual no código e nas verificações antes de mudar um contrato.

Prossiga com decisões locais e reversíveis. Consulte o mantenedor quando houver uma dúvida que mude o resultado, uma alteração incompatível de contrato ou risco de perda de dados. Registre divergências entre código e documentação e resolva as que fizerem parte da tarefa.

## Normas de implementação

- Escreva código e configuração executável em **TypeScript estrito**. Mantenha a checagem de índices e de valores nulos. Valide dados externos na borda. Use `unknown` e estreitamento de tipos para entradas desconhecidas. Reserve JavaScript para a saída gerada pelo build e para dependências de terceiros.
- Use **nomes completos e descritivos em inglês** para variáveis, parâmetros, funções, métodos, tipos, constantes e arquivos. Nomeie ações com verbos e condições com nomes que indiquem o teste. Preserve nomes impostos por APIs e formatos compatíveis, como chaves de receitas exportadas e propriedades do Three.js.
- Dê **uma responsabilidade a cada função** e mantenha a mesma escala de abstração no corpo. Divida funções com etapas independentes ou que já exigem rolagem para entender. Use retornos antecipados para descartar casos inválidos ou que não se aplicam.
- Prefira **dados tipados separados de ações**. Guarde presets, opções e configurações em dados declarativos. Calcule a partir de entradas explícitas. Concentre alterações de estado no ponto de composição e efeitos nas bordas de renderização, do DOM e dos downloads.
- Comente a **razão**, o contrato ou a restrição que o código sozinho não explica. Remova comentários que só narram a próxima linha ou guardam código desativado.
- Separe arquivos por responsabilidade. Reuse utilitários compartilhados em `src/core/` antes de duplicar matemática vetorial, curvas ou ruído. Extraia uma pasta ou dependência quando tiver um papel concreto. Preserve a direção das dependências descrita no README (validada por `tests/core-architecture.test.ts`).

## Governança documental

Cada documento raiz possui um papel único sem sobreposição:

| Documento | Papel | O que mantém |
| --- | --- | --- |
| `AGENTS.md` | Constituição | Normas de engenharia, skills e verificação |
| [README.md](README.md) | Mapa | Como rodar, uso do editor e onde alterar cada camada |
| [ROADMAP.md](ROADMAP.md) | Estado | Entregas, bloqueios, critérios abertos e módulos realocados |
| [CHANGELOG.md](CHANGELOG.md) | Histórico | Decisões duráveis, correções e alterações entregues |

## Skills do projeto

Consulte os arquivos em [`.agents/skills/`](.agents/skills/). Use `nd-explain` na comunicação e na documentação. Carregue as demais conforme a tarefa.

| Trabalho | Skills |
| --- | --- |
| Implementação e arquitetura | [clean-code](.agents/skills/clean-code/SKILL.md), [lang-typescript](.agents/skills/lang-typescript/SKILL.md), [architecture-quality](.agents/skills/architecture-quality/SKILL.md), [refactoring](.agents/skills/refactoring/SKILL.md) |
| Interface e verificação | [redesign-ui](.agents/skills/redesign-ui/SKILL.md), [accessibility](.agents/skills/accessibility/SKILL.md), [lang-css](.agents/skills/lang-css/SKILL.md), [testing-quality](.agents/skills/testing-quality/SKILL.md) |
| Documentação e instruções | [nd-explain](.agents/skills/nd-explain/SKILL.md), [docs-governance](.agents/skills/docs-governance/SKILL.md), [living-docs-governance](.agents/skills/living-docs-governance/SKILL.md), [generate-agents-md](.agents/skills/generate-agents-md/SKILL.md) |

## Verificação e documentação da entrega

- Em toda mudança, revise **README, ROADMAP e CHANGELOG** no mesmo trabalho. Atualize em cada um a informação que ele mantém. Registre mudanças relevantes para quem usa ou mantém o projeto no changelog.
- Rode `npm test` e `npm run build`. Mudanças na interface ou no motor 3D exigem também exercício do fluxo afetado em navegador com WebGL. Execute uma sessão gráfica de teste por vez.
- Confira links de documentação e comandos alterados. Informe o que executou, o resultado de cada verificação e qualquer parte ainda sem evidência.
