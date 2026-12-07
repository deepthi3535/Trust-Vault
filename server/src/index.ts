import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp, ensureSeededAdmin } from './app.js';
import { createDbClient } from './db/index.js';
import { runMigrations } from './db/migrate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 4000);
const staticDir = path.resolve(__dirname, '../../client/dist');

async function main(): Promise<void> {
  const db = createDbClient();
  await runMigrations(db);
  await ensureSeededAdmin(db);

  const app = createApp(db, { staticDir });

  const server = app.listen(port, () => {
    console.log(`TrustVault server listening on http://localhost:${port} (${db.dialect})`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
