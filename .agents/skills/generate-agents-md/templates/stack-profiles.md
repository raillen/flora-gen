# Perfis de Stack Técnica para AGENTS.md

Utilize as diretrizes abaixo para preencher os comandos de verificação, limites de hardware e pirâmide de testes específicos para a tecnologia do projeto:

---

## 1. Rust / C++ (Sistemas, Baixo Nível, Gráficos)

- **Limites de Hardware:**
  - `CARGO_BUILD_JOBS=4` (ou `2` para builds com FFI C++, Qt ou macros pesadas).
  - Alvos efêmeros em `target/agent-<id>` devem ser limpos após a tarefa.
  - Testes com FFI, OpenGL ou GUI exigem `-- --test-threads=1`.
- **Invariantes de Código:**
  - Proibidos `unwrap()`, `expect()`, `panic!`, `todo!` fora de testes.
  - Validação estrita de floats (`NaN`/`Inf`), aritmética segura e recursão limitada.
- **Comandos de Gates:**
  ```bash
  CARGO_BUILD_JOBS=1 cargo fmt -- --check
  CARGO_BUILD_JOBS=1 cargo clippy --all-targets -- -D warnings
  CARGO_BUILD_JOBS=2 cargo test --lib
  ```

---

## 2. TypeScript / JavaScript (Node, React, Next.js, Vite)

- **Limites de Hardware:**
  - Evitar execuções concorrentes descontroladas de Jest/Vitest em máquinas modestas (`--maxWorkers=2` ou `--threads=false`).
  - Limpar caches temporários (`.turbo/`, `.next/cache/`, `node_modules/.cache/agent-*`).
- **Invariantes de Código:**
  - Strict mode TypeScript obrigatório (`noImplicitAny`, zero `as any` sem justificativa profunda).
  - UI fina: regras de negócio residem em hooks puros ou serviços desacoplados de componentes visuais.
- **Comandos de Gates:**
  ```bash
  npm run typecheck # ou pnpm tsc --noEmit
  npm run lint
  npm test -- --maxWorkers=2 --runInBand
  ```

---

## 3. Python (FastAPI, Django, Engenharia de Dados, AI/ML)

- **Limites de Hardware:**
  - Pytest em paralelo com `pytest-xdist`: fixar `-n 2` ou `-n 4`.
  - Isolar ambientes virtuais (`uv`, `poetry` ou `.venv`). Nunca executar `pip install` global.
  - Alocar checkpoints e datasets pesados fora do git e de diretórios de agentes.
- **Invariantes de Código:**
  - Tipagem estrita com `mypy` / `pyright`.
  - Tratamento explícito de exceções (evitar `except Exception: pass`).
- **Comandos de Gates:**
  ```bash
  ruff check .
  ruff format --check .
  mypy src/
  pytest -v --maxfail=1 -n 2
  ```

---

## 4. Go (Microsserviços, Ferramentas CLI, Cloud)

- **Limites de Hardware:**
  - Compilação Go é leve, mas testes de integração com containers (Testcontainers) exigem budget de RAM.
- **Invariantes de Código:**
  - Checagem estrita de retorno de erros (`if err != nil`). Proibido ignorar erros com `_`.
  - Ausência de `panic()` em pacotes de biblioteca.
- **Comandos de Gates:**
  ```bash
  golangci-lint run
  go test -v -race -timeout 30s ./...
  ```
