import { spawn } from 'node:child_process';
import net from 'node:net';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const children = [];

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function waitForPort(port, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function runSyncLike(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', shell: isWin });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
  });
}

function launch(name, cmd, args) {
  const child = spawn(cmd, args, { stdio: 'inherit', shell: isWin });
  children.push(child);
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
}

function shutdown() {
  for (const child of children) {
    try {
      child.kill();
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

async function main() {
  const pgRunning = await isPortOpen(5432);
  if (!pgRunning) {
    console.log('No PostgreSQL detected on port 5432 — starting built-in local PostgreSQL...');
    launch('db', 'node', ['apps/api/scripts/local-pg.mjs']);
    const ready = await waitForPort(5432, 60000);
    if (!ready) {
      console.error('Timed out waiting for local PostgreSQL on port 5432.');
      shutdown();
    }
    // Give Postgres a brief moment to accept connections for hrnest_db
    await new Promise((r) => setTimeout(r, 1500));
  } else {
    console.log('Detected existing PostgreSQL server on port 5432.');
  }

  console.log('Syncing Prisma schema and ensuring demo seed data...');
  await runSyncLike(npmCmd, ['--prefix', 'apps/api', 'run', 'prisma:push']);
  await runSyncLike(npmCmd, ['--prefix', 'apps/api', 'run', 'prisma:seed']);

  console.log('\nStarting HRNest API (http://localhost:4000) and Web App (http://localhost:5173)...\n');
  launch('api', npmCmd, ['--prefix', 'apps/api', 'run', 'dev']);
  launch('web', npmCmd, ['--prefix', 'apps/web', 'run', 'dev']);
}

main().catch((err) => {
  console.error(err);
  shutdown();
});
