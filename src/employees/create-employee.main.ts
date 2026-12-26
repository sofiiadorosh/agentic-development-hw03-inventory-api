import { loadConfig } from '../config.js';
import { createDatabase } from '../db/client.js';
import { runCreateEmployeeCli } from './create-employee.cli.js';
import { readPasswordFromTerminal } from './read-password.js';

const config = loadConfig();
const { db, sqlite } = createDatabase(config.DATABASE_PATH);

try {
  process.exitCode = await runCreateEmployeeCli({
    db,
    args: process.argv.slice(2),
    readPassword: readPasswordFromTerminal,
    output: process.stdout,
  });
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  sqlite.close();
}
