.PHONY: install dev build lint format test typecheck check prod prod-local prod-down backup restore db-push db-seed test-rapido test-smoke test-seguridad test-e2e test-carga test-sistema test-todo

install: ## Instala dependencias con pnpm
	pnpm install

setup: ## Fresh setup reproducible: infra + migraciones + seed (idempotente)
	docker compose up -d postgres mailpit
	@echo "Esperando Postgres…"; until docker exec pis-postgres pg_isready -U $${POSTGRES_USER:-pis} >/dev/null 2>&1; do sleep 2; done
	pnpm --filter @pis/db db:migrate
	pnpm --filter @pis/db db:seed

dev: ## Levanta Postgres/Mailpit en Docker + Vite y Fastify en host
	docker compose up -d postgres mailpit
	pnpm dev

build:
	pnpm build

lint:
	pnpm lint

format:
	pnpm format

test: ## Vitest en todo el monorepo
	pnpm test

typecheck:
	pnpm typecheck

check: ## Gate de calidad: Biome + typecheck + tests
	pnpm check

prod-local prod: ## Emulación 100% fiel de producción (Nginx + API + DB)
	docker compose -f deploy/docker-compose.prod.yml up --build

prod-down:
	docker compose -f deploy/docker-compose.prod.yml down

PROD = docker compose -f deploy/docker-compose.prod.yml

backup: ## Respaldo inmediato (BD + documentos) en deploy/backups/ (RNF-03)
	$(PROD) --profile backup run --rm backup /bin/sh /opt/backup/respaldo.sh

restore: ## Restaura un respaldo y verifica la cadena: make restore SELLO=20261005T070000Z
	@test -n "$(SELLO)" || (echo "Uso: make restore SELLO=<sello del respaldo>"; exit 1)
	$(PROD) stop web
	$(PROD) --profile backup run --rm backup /bin/sh /opt/backup/restaurar.sh $(SELLO)
	$(PROD) start web
	$(PROD) exec web node apps/api/dist/scripts/verificar-auditoria.js

db-push: ## Atajo de prototipado (NO auditable; prefiere db-migrate)
	pnpm --filter @pis/db db:push

db-migrate: ## Aplica migraciones versionadas de drizzle/
	pnpm --filter @pis/db db:migrate

db-seed: ## Catálogos + demo (idempotente, solo dev)
	pnpm --filter @pis/db db:seed

db-seed-base: ## Solo catálogos (seguro en prod)
	pnpm --filter @pis/db db:seed:base

# ── Pruebas del sistema (ver scripts/pruebas/ejecutar-pruebas.sh --help) ──
# BASE_URL=http://localhost para prod-local (default: dev en :5173)
PRUEBAS = bash scripts/pruebas/ejecutar-pruebas.sh

test-rapido: ## Estáticas + unitarias (sin entorno; antes de cada commit)
	$(PRUEBAS) rapido

test-smoke: ## Humo HTTP contra el entorno levantado
	$(PRUEBAS) smoke

test-seguridad: ## Autenticación, RBAC, fugas de error, cabeceras
	$(PRUEBAS) seguridad

test-e2e: ## E2E de API + interfaz (Playwright)
	$(PRUEBAS) e2e-api e2e-ui

test-carga: ## Carga y rendimiento (CARGA_USUARIOS, CARGA_SEGUNDOS, CARGA_P95_MS)
	$(PRUEBAS) carga

test-sistema: ## smoke + seguridad + e2e + auditoría
	$(PRUEBAS) sistema

test-todo: ## Todas las pruebas
	$(PRUEBAS) todo
