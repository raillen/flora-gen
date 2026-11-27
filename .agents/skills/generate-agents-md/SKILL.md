---
name: generate-agents-md
description: >-
  Author, audit, refactor, and generate robust, production-grade AGENTS.md files for any software project.
  Embeds agnostic patterns: anti-sycophancy, host resource guardrails, progressive disclosure, layered testing, and structured handoffs.
---

# AGENTS.md Architect & Generator

Use this skill whenever you need to create, refactor, audit, or standardize an `AGENTS.md` file for any software repository.

An effective `AGENTS.md` is not a generic summary of the project. It is an **authoritative operational manual** that constrains and guides autonomous coding agents (Claude, Codex, OpenCode, Gemini/Antigravity, etc.) to produce high-integrity code, prevent host system crashes, eliminate sycophancy, and maintain architectural cohesion.

---

## 1. Discovery & Repository Audit

Before writing or editing `AGENTS.md`, execute a systematic scan of the target repository:

1. **Stack & Tooling Discovery:**
   - Detect primary language(s), package managers, compilers, and frameworks.
   - Detect build runners and linters (`cargo`, `npm`, `pnpm`, `pytest`, `golangci-lint`, `cmake`, etc.).
2. **Resource Footprint & Hardware Sensitivity:**
   - Are there heavy compilation steps? (e.g., C++, Rust macros, complex FFI, shaders, large TypeScript projects).
   - Does building without concurrency limits risk OOM (Out Of Memory) or swap thrashing?
   - Do tests spawn graphical interfaces, display servers, or GPU contexts that require headless flags (e.g., `offscreen`, xvfb, mock drivers)?
3. **Repository Topology & Boundaries:**
   - Is it a monorepo or single package?
   - What are the protected branches (`main`, `master`, `production`)?
   - Where are decisions documented? (e.g., `docs/decisions/`, `website/docs/`, ADRs, RFCs).
4. **Existing Governance Audit:**
   - Check existing `CONTRIBUTING.md`, `README.md`, `CLAUDE.md`, or previous `AGENTS.md`.
   - Identify obsolete or dated instructions that must be removed.

---

## 2. The 6 Non-Negotiable Pillars

Every generated `AGENTS.md` must be structured around the following 6 pillars:

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        AGENTS.md Architecture                          │
├────────────────────────────────────────────────────────────────────────┤
│ 1. Postura Técnica & Processo de Decisão (Anti-Sycophancy)             │
│ 2. Limites Rígidos & Invariantes de Arquitetura (Hard Boundaries)      │
│ 3. Governança de Recursos do Host (Hardware Guardrails)                │
│ 4. Divulgação Progressiva de Contexto (Progressive Disclosure)         │
│ 5. Estratégia de Testes em Camadas & "Truthful Delivery"               │
│ 6. Protocolo de Ciclo de Tarefas & Handoff Estruturado                 │
└────────────────────────────────────────────────────────────────────────┘
```

### Pillar 1: Postura Técnica e Processo de Decisão (Anti-Sycophancy)
- **Pedido é intenção, não especificação:** Se a solução solicitada pelo usuário contiver defeitos conceituais, redundância ou violar a arquitetura, o assistente **deve debater antes de implementar**.
- **O melhor argumento técnico prevalece:** Concordar por complacência (*sycophancy*) e discordar por teimosia são falhas de engenharia equivalentes.
- **Critérios de desempate ordenados (Ordem Estrita):**
  1. Integridade de dados do usuário e estabilidade (zero data loss, zero crashes).
  2. Acessibilidade e ergonomia (teclado, foco, contraste, clareza).
  3. Orçamento de hardware (CPU, RAM, disco, sem trabalho inútil por ciclo).
  4. Coerência com a arquitetura estabelecida (uma única fonte de verdade).
  5. Familiaridade e padrões convencionais da indústria.
- **Honestidade Epistêmica:** Distinguir fatos verificados de suposições ou hipóteses. Proibido afirmar que consultou sem ter inspecionado o código.

### Pillar 2: Limites Rígidos e Invariantes Arquiteturais
- **Princípio de Conservação de Código:** `Reaproveitar → Refatorar → Mover → Reescrever (último caso)`.
- **Uma Fonte de Verdade:** Desacoplamento estrito entre núcleo/domínio e camadas externas (UI, CLI, adaptadores, drivers).
- **Tratamento de Dados Hostis:** Entradas externas, arquivos de upload, argumentos de CLI e plugins são hostis. Sanitização obrigatória nas bordas.
- **Estabilidade Rigorosa:** Proibição de crashes silenciosos ou panics em código de produção. Tratamento explícito de erros com tipos tipados (`Result`, exceptions controladas).
- **Clean-Room e Licenciamento:** Proibição de engenharia reversa de código proprietário; rastreamento de licenças de assets adicionados.

### Pillar 3: Governança de Recursos do Host (Hardware Guardrails)
- **Teto de Paralelismo (`Concurrency Ceilings`):** Fixar limites explícitos de jobs em compilação e testes (ex: `-j 4`, `--max-workers=2`) para prevenir travamentos por OOM ou saturação de Swap.
- **Auditoria de Disco:** Inspecionar partição (`df -h .`) antes e após tarefas pesadas (>90% ou <15GB exige purga imediata).
- **Ciclo de Vida de Alvos Efêmeros:** Pastas temporárias de build geradas para agentes isolados (ex: `target/agent-*`, `.cache/agent-*`) DEVEM ser removidas (`rm -rf`) ao final da tarefa.
- **Testes com Display:** Execução serial e obrigatoriamente headless (`offscreen`) para suítes de interface.

### Pillar 4: Divulgação Progressiva de Contexto (Progressive Disclosure)
- **Funil de Leitura:**
  1. Estado atual do git (`git status`, branch, tarefas abertas).
  2. Registro canônico de decisões vigentes.
  3. Rota temática específica da tarefa (tabela "Se sua tarefa é X, consulte Y").
  4. Testes e contratos do módulo antes de inspecionar a implementação.
- **Proibição de Sobrecarga:** Nunca pré-carregar dezenas de documentos ou diretórios inteiros sem necessidade comprovada.

### Pillar 5: Estratégia de Testes em Camadas e "Truthful Delivery"
- **Status Obrigatório de Verificação:** Apenas `pass`, `fail`, `not run` ou `blocked`. Compilação não é prova de execução em runtime; existência de teste não prova que rodou.
- **Pirâmide de Testes Específica:** Mapear as camadas de verificação (Unitário Puro → Contratos em Memória → Automação de Interface Headless → Fuzzing/Bordas → Regressão Visual/E2E).
- **Gates Reais e Reproduzíveis:** Incluir apenas comandos executáveis reais, configurados com as flags de teto de hardware e isolamento.

### Pillar 6: Protocolo de Tarefas e Handoff Padronizado
- **Ciclo de Execução:** `TASK → Gap Matrix → Plano Mínimo → Implementação Focada → Verificação → Handoff`.
- **Template Obrigatório de Entrega:**
  - **Intenção**
  - **Fontes Consultadas**
  - **Gap Encontrado**
  - **Alterações Feitas**
  - **Verificação** (comandos, SHAs, status)
  - **Sanidade do Host** (disco limpo, targets efêmeros purgados)
  - **Riscos / Limitações**
  - **Próximo Passo Concreto**

---

## 3. Anti-Padrões a Evitar

Ao gerar ou refatorar um `AGENTS.md`, garanta que:
1. **NÃO contenha datas efêmeras no cabeçalho ou títulos:** Evite `AGENTS.md (atualizado em 2026-10-15)` ou referências a checkpoints transitórios que caducam em dias.
2. **NÃO hardcode hashes de commit como estado permanente:** O estado do código deve ser lido via `git rev-parse HEAD`.
3. **NÃO misture regras de formatação sintática com governança:** Delegue regras como "ordem de imports" ou "alinhamento de chaves" a linters automatizados configurados no repositório.
4. **NÃO invente comandos fictícios:** Sempre confirme a sintaxe de scripts e flags no `package.json`, `Cargo.toml`, `Makefile` ou `pyproject.toml`.

---

## 4. Referências e Templates

Consulte os arquivos auxiliares desta skill:
- Base Universal: [`templates/AGENTS.md.template`](./templates/AGENTS.md.template)
- Perfis por Tecnologia: [`templates/stack-profiles.md`](./templates/stack-profiles.md)
- Checklist de Validação: [`checks/invariants-check.md`](./checks/invariants-check.md)
