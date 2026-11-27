---
name: redesign-ui
description: >-
  Redesign de sites/apps existentes para qualidade premium sem reescrever do zero.
  Audita padrões genéricos de AI e aplica upgrades no stack atual. Use com /redesign-ui
  ao melhorar UI legada, "deixar bonito", polir SaaS ou remover visual genérico.
  Triggers: Redesign, melhorar UI existente, polir frontend, anti-AI visual, upgrade
  design, modernizar interface.
---

# Redesign UI (projetos existentes)

## Sequência

1. **Scan** — framework, método de estilo (Tailwind/CSS/styled), padrões atuais (`package.json`, layouts, tokens).
2. **Diagnose** — listar padrões genéricos, pontos fracos, estados faltando.
3. **Fix** — upgrades no stack atual. Sem rewrite. Sem migrar framework sem pedido.

## Prioridade de impacto

1. Swap de fonte  
2. Limpeza de paleta  
3. Hover/active/focus  
4. Layout e spacing (grid, max-width)  
5. Componentes genéricos → alternativas  
6. Loading / empty / error  
7. Escala tipográfica fina  

## Auditoria rápida

### Tipografia
- Inter/default browser → Geist/Outfit/Satoshi (ou par editorial serif+sans)
- Headlines sem presença; body largo demais; só 400/700; números sem tabular nums
- Orfãos: `text-wrap: balance` / `pretty`

### Cor e superfície
- `#000` puro; accents gritantes; >1 accent; grays warm+cool misturados
- Gradiente roxo/azul AI; shadow genérica preta; seções flat sem profundidade
- Seção dark solta em página light (ou o inverso)

### Layout
- Tudo centrado simétrico; 3 cards iguais; `100vh` em vez de `100dvh`
- Flex-math frágil; sem max-width; ritmo vertical inconsistente; CTAs desalinhados em cards

### Interação
- Sem hover/active/focus; transitions zero; spinner genérico; empty/error ausentes
- Links `#`; nav sem estado ativo; animar `top/left/width/height`

### Conteúdo e a11y
- Lorem, Acme, clichês AI; div soup; alt vazio em imagens reais; z-index 9999
- Skip link, validação de form, 404 branded, links legais

## Regras

- Trabalhar com o stack existente.
- Não quebrar funcionalidade; validar após mudanças relevantes.
- Checar deps antes de novas libs; Tailwind v3 ≠ v4.
- Mudanças reviewable e focadas.

Para direção visual de tela **nova**, use `premium-ui` ou `minimalist-ui`.  
Para semântica/a11y, use `semantic-web`.
