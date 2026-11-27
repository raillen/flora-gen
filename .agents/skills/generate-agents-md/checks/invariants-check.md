# Checklist de Validação de AGENTS.md

Antes de finalizar e commitar qualquer `AGENTS.md`, verifique rigorosamente os seguintes itens:

- [ ] **Sem Armadilhas Temporais:** O documento não contém datas transitórias no título ou cabeçalho que fiquem obsoletas em poucos dias.
- [ ] **Sem Hashes Fixos de Commit:** Não há hashes de commit cravados como estado perpétuo do repositório.
- [ ] **Anti-Sycophancy Ativo:** Contém a diretriz explícita de "Pedido é intenção, não especificação" e ordem definida de critérios de desempate.
- [ ] **Governança de Recursos do Host:** Define limites explícitos de paralelismo (jobs/workers), auditoria de disco (`df -h`) e obrigação de purga de diretórios efêmeros (`target/agent-*`, `.cache/agent-*`).
- [ ] **Progressive Disclosure:** Contém ordem clara de leitura em funil e tabela de roteamento temático para documentos canônicos.
- [ ] **Truthful Delivery:** Exige status explícitos (`pass`, `fail`, `not run`, `blocked`) e estabelece que compilação não comprova runtime.
- [ ] **Comandos Verificados e Reais:** Todos os comandos de gate citados existem e funcionam no repositório analisado (sem alucinações de scripts).
- [ ] **Formato de Handoff Padronizado:** Exige o relatório estruturado de entrega com os 8 campos canônicos.
