#!/bin/sh
# Runs before the app starts, in every environment: migrations first, then seeders.
# Migrations and seeders are the same code everywhere; only the runtime differs. The production
# image has no ts-node/typescript, so APP_ENV=local runs against src/ and anything else
# runs the compiled dist/. The data each seeder applies depends on APP_ENV (see seeds/run.ts).
#
# POSIX sh on purpose (not bash): node:alpine ships without bash and installing packages in the
# runtime stage is forbidden by the Docker policy. Keep this script POSIX-compatible.
set -eu

: "${APP_ENV:?APP_ENV is not defined (must be local | qa | production)}"

if [ "${APP_ENV}" = "local" ]; then
  echo "[entrypoint] APP_ENV=local -> migrations and seeders via ts-node (src/)"
  node --run migration:run:local
  node --run seed:local
else
  echo "[entrypoint] APP_ENV=${APP_ENV} -> migrations and seeders via node (dist/)"
  node --run migration:run
  node --run seed
fi

echo "[entrypoint] Migrations and seeders OK, starting the app..."
exec "$@"
