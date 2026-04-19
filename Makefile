.PHONY: help dev dev-down dev-logs db-up db-down db-logs migrate seed sim test smoke clean

NOT_IMPLEMENTED = @echo "⚠️  not implemented yet — see DEA-2 subtasks (/DEA/issues/DEA-2)"

help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  %-12s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

dev: ## Boot full stack: Timescale + ingest + simulator + dashboard
	docker compose up -d --build db ingest simulator dashboard
	@echo "✅ stack is booting. Dashboard: http://localhost:5173  Ingest: http://localhost:4000"
	@echo "   tail logs: 'make dev-logs'"

dev-down: ## Stop the full stack
	docker compose down

dev-logs: ## Tail all service logs
	docker compose logs -f db ingest simulator dashboard

db-up: ## Start TimescaleDB via docker compose
	docker compose up -d db
	@echo "db is booting — use 'make db-logs' to watch, 'make migrate' to apply schema"

db-down: ## Stop TimescaleDB
	docker compose down

db-logs: ## Tail TimescaleDB logs
	docker compose logs -f db

migrate: ## Apply db/migrations/*.sql against the running db
	@for f in db/migrations/*.sql; do \
		echo "→ applying $$f"; \
		docker compose exec -T db psql -U deos -d deos -v ON_ERROR_STOP=1 -f - < "$$f" || exit 1; \
	done
	@echo "✅ migrations applied"

seed: ## Insert a device row for the simulator (idempotent)
	@echo "ℹ️  the simulator upserts its own device on boot — run 'make sim'"

sim: ## Run the device simulator (expects ingest reachable at INGEST_URL, default http://localhost:4000)
	pnpm --filter @deos/simulator start

test: ## Run all package test suites
	pnpm -r test

smoke: ## End-to-end smoke test (boots stack, asserts a reading lands)
	$(NOT_IMPLEMENTED)
	@echo "   lands in DEA-7"

clean: ## Remove build artefacts and node_modules
	rm -rf node_modules packages/*/node_modules packages/*/dist
