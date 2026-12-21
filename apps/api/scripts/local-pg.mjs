import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../.pgdata');

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: process.env.POSTGRES_USER || 'hrnest',
  password: process.env.POSTGRES_PASSWORD || 'hrnest_secret',
  port: Number(process.env.POSTGRES_PORT || 5432),
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});

async function start() {
  const alreadyInitialized = fs.existsSync(path.join(dataDir, 'PG_VERSION'));
  if (!alreadyInitialized) {
    console.log('[db] Initializing local PostgreSQL data directory...');
    await pg.initialise();
  }

  console.log('[db] Starting local PostgreSQL on localhost:5432...');
  await pg.start();

  try {
    await pg.createDatabase(process.env.POSTGRES_DB || 'hrnest_db');
    console.log('[db] Created database "hrnest_db".');
  } catch {
    // Database already exists
  }

  console.log('[db] Local PostgreSQL is ready (postgresql://hrnest:hrnest_secret@localhost:5432/hrnest_db)');
}

async function shutdown() {
  console.log('\n[db] Stopping local PostgreSQL...');
  try {
    await pg.stop();
  } catch {
    // ignore
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

start().catch((err) => {
  console.error('[db] Failed to start local PostgreSQL:', err);
  process.exit(1);
});
