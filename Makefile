# --- Configuration ---
DOCKER_DIR = docker

.PHONY: help up down restart status logs test clean seed sql

help: ## Display this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-15s\033[0m %s\n", $$1, $$2}'

up: ## Start the full stack (Cluster + API + Dashboard) in Pure Bind Mode
	@echo "Ensuring node1 is safe to bootstrap..."
	@sed -i '' 's/safe_to_bootstrap: 0/safe_to_bootstrap: 1/' $(DOCKER_DIR)/mariadb/node-1/data/grastate.dat 2>/dev/null || true
	cd $(DOCKER_DIR) && docker-compose up -d --build
	@echo "Full stack is starting in LIVE mode (Bind Mounts)."
	@echo "API: http://localhost:3000"
	@echo "Dashboard: http://localhost:5173 (Hot Reload enabled)"

dashboard: ## Open the interactive dashboard
	open http://localhost:5173 2>/dev/null || xdg-open http://localhost:5173

seed: ## Inject 50 initial test records
	@echo "Injecting 50 initial records..."
	@curl -s -X POST "http://localhost:3000/api/ingest?count=50" > /dev/null && echo "✅ 50 records injected successfully." || echo "❌ Error: API not ready."

down: ## Stop all containers
	cd $(DOCKER_DIR) && docker-compose stop

restart: ## Restart full stack
	cd $(DOCKER_DIR) && docker-compose restart

status: ## Validate quorum and sync status
	docker exec -it node1 bash /scripts/cluster/validate-cluster.sh

logs: ## Show all logs (DB + API)
	cd $(DOCKER_DIR) && docker-compose logs -f

test: ## Run chaos and recovery test suite
	@echo "Running resilience tests..."
	npm test

clean: ## Stop and DELETE all data (including local DB folders)
	cd $(DOCKER_DIR) && docker-compose down -v
	@echo "Cleaning local data folders..."
	rm -rf $(DOCKER_DIR)/mariadb/*/data/*
	@echo "Environment cleaned completely."

sql: ## Open MySQL console on Node 1
	docker exec -it node1 mysql -u root -proot_pass_123 test_cluster
