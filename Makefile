dev:
	docker compose -f compose.local.yaml up --build -d

all:
	docker compose -f compose.local.yaml up --build -d && sleep 2 && docker compose -f compose.local.yaml exec base_backend node --run migration:run:local

build:
	cd src && bun run build

test:
	cd src && bun run test

seed:
	docker compose -f compose.local.yaml exec base_backend node --run seed:local

migration:
	docker compose -f compose.local.yaml exec base_backend node --run migration:run:local

revert:
	docker compose -f compose.local.yaml exec base_backend node --run migration:revert:local

stop:
	docker compose -f compose.local.yaml stop

down:
	docker compose -f compose.local.yaml down

down-volumes:
	docker compose -f compose.local.yaml down --volumes

down-all:
	docker compose -f compose.local.yaml down -v --rmi all

prod-up:
	@test -f src/.env.production || { echo "Missing src/.env.production (copy src/.env.local.example and fill it in)"; exit 1; }
	docker compose -f compose.yaml up --build -d

prod-down:
	docker compose -f compose.yaml down
