import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';

const config = loadConfig();
const { db, sqlite } = createDatabase(config.DATABASE_PATH);
const app = createApp({ db, sessionTtlHours: config.SESSION_TTL_HOURS });

const server = app.listen(config.PORT, () => {
  console.log(`Inventory API listening on http://localhost:${config.PORT}`);
});

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down`);
  server.close(() => {
    sqlite.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
