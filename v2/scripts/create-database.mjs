/**
 * One-off: create telegram_drive_v2 database on remote Postgres.
 * Usage (from v2/scripts): node create-database.mjs
 * Requires: npm install pg (in this folder)
 */
import pg from 'pg';

const ADMIN_URL = process.env.ADMIN_DATABASE_URL;
if (!ADMIN_URL) {
  console.error(
    'Set ADMIN_DATABASE_URL (connect to postgres DB), e.g.\n' +
      'postgres://USER:PASSWORD@HOST:5432/postgres?sslmode=disable'
  );
  process.exit(1);
}

const DB_NAME = process.env.V2_DB_NAME || 'telegram_drive_v2';

const client = new pg.Client({ connectionString: ADMIN_URL });

try {
  await client.connect();
  const exists = await client.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB_NAME]
  );
  if (exists.rowCount > 0) {
    console.log(`Database "${DB_NAME}" already exists.`);
  } else {
    await client.query(`CREATE DATABASE ${DB_NAME}`);
    console.log(`Created database "${DB_NAME}".`);
  }
  const appUrl = ADMIN_URL.replace(/\/[^/]*(\?|$)/, `/${DB_NAME}$1`);
  console.log('\nV2 connection string (set in v2/.env):');
  console.log(`DATABASE_URL=${appUrl}`);
} catch (err) {
  console.error('Failed:', err.message);
  process.exit(1);
} finally {
  await client.end();
}
