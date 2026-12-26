#!/usr/bin/env bash
# Creates one demonstration account per role (administrator, porter, resident) in a running deployment, reusing the
# same seeder code the app uses. Run it on the server, in the app directory: bash create-demo-users.sh
# Each role has its own password (DEMO_ADMIN_PASSWORD, DEMO_PORTER_PASSWORD, DEMO_RESIDENT_PASSWORD in .env.production)
# and none may repeat another one or the owner's FIRST_ADMIN_PASSWORD, so one leaked demo password opens only that role. The seeder only syncs the role of an email that already exists, so to
# change a demo password delete the account (soft delete) and use another email.
# These accounts exist so a reviewer can try every role. Delete them when the course evaluation is over.
set -euo pipefail

docker compose --env-file .env.production -f compose.prod.yaml run --rm --no-deps --entrypoint node backend -e "
const { AppDataSource } = require('./dist/infrastructure/database/data-source');
const { runUserSeed } = require('./dist/infrastructure/database/seeds/user/user-seed.runner');
const admin = process.env.DEMO_ADMIN_PASSWORD;
const porter = process.env.DEMO_PORTER_PASSWORD;
const resident = process.env.DEMO_RESIDENT_PASSWORD;
const passwords = [admin, porter, resident, process.env.FIRST_ADMIN_PASSWORD];
if ([admin, porter, resident].some((password) => !password || password.length < 12)) throw new Error('DEMO_ADMIN_PASSWORD, DEMO_PORTER_PASSWORD and DEMO_RESIDENT_PASSWORD must be set in .env.production (12+ characters each)');
if (new Set(passwords.filter(Boolean)).size !== passwords.filter(Boolean).length) throw new Error('The demo passwords must all differ from each other and from FIRST_ADMIN_PASSWORD');
(async () => {
  const dataSource = await AppDataSource.initialize();
  try {
    await runUserSeed(dataSource, [
      { name: 'Administrador Demo', nickName: 'admin.demo', email: 'admin.demo@example.com', password: admin, roleKey: 'admin' },
      { name: 'Porteria Demo', nickName: 'porteria.demo', email: 'porteria.demo@example.com', password: porter, roleKey: 'porter' },
      { name: 'Residente Demo', nickName: 'residente.demo', email: 'residente.demo@example.com', password: resident, roleKey: 'resident' },
    ], 'production');
  } finally {
    await dataSource.destroy();
  }
})().catch((error) => { console.error(error); process.exit(1); });
"
