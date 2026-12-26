#!/usr/bin/env bash
# Creates one demonstration account per role (administrator, porter, resident) in a running deployment, reusing the
# same seeder code the app uses. Run it on the server, in the app directory: bash create-demo-users.sh
# The password comes from DEMO_USERS_PASSWORD in .env.production and must differ from the owner's FIRST_ADMIN_PASSWORD,
# so a demo account never opens the owner account. The seeder only syncs the role of an email that already exists, so to
# change a demo password delete the account (soft delete) and use another email.
# These accounts exist so a reviewer can try every role. Delete them when the course evaluation is over.
set -euo pipefail

docker compose --env-file .env.production -f compose.prod.yaml run --rm --no-deps --entrypoint node backend -e "
const { AppDataSource } = require('./dist/infrastructure/database/data-source');
const { runUserSeed } = require('./dist/infrastructure/database/seeds/user/user-seed.runner');
const password = process.env.DEMO_USERS_PASSWORD;
if (!password || password.length < 12) throw new Error('DEMO_USERS_PASSWORD must be set in .env.production (12+ characters)');
if (password === process.env.FIRST_ADMIN_PASSWORD) throw new Error('DEMO_USERS_PASSWORD must differ from FIRST_ADMIN_PASSWORD');
(async () => {
  const dataSource = await AppDataSource.initialize();
  try {
    await runUserSeed(dataSource, [
      { name: 'Administrador Demo', nickName: 'admin.demo', email: 'admin.demo@example.com', password, roleKey: 'admin' },
      { name: 'Porteria Demo', nickName: 'porteria.demo', email: 'porteria.demo@example.com', password, roleKey: 'porter' },
      { name: 'Residente Demo', nickName: 'residente.demo', email: 'residente.demo@example.com', password, roleKey: 'resident' },
    ], 'production');
  } finally {
    await dataSource.destroy();
  }
})().catch((error) => { console.error(error); process.exit(1); });
"
