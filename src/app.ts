import express, { type ErrorRequestHandler, type Express } from 'express';
import { authenticate } from './auth/authenticate.js';
import { createLoginRouter } from './auth/login.router.js';
import { createLogoutRouter } from './auth/logout.router.js';
import { createMeRouter } from './auth/me.router.js';
import { createSessionStore } from './auth/sessions.js';
import type { Db } from './db/client.js';
import { createEmployeesRouter } from './employees/employees.router.js';
import { createHealthRouter } from './health/health.router.js';
import { createMovementsRouter } from './stock/movements.router.js';
import { createProductsRouter } from './stock/products.router.js';
import { createStockLevelsRouter } from './stock/stock-levels.router.js';
import { createStock } from './stock/stock.js';

export interface AppDependencies {
  db: Db;
  sessionTtlHours: number;
  now?: () => Date;
}

export function createApp({
  db,
  sessionTtlHours,
  now = () => new Date(),
}: AppDependencies): Express {
  const sessions = createSessionStore(db, { ttlHours: sessionTtlHours, now });
  const stock = createStock(db, { now });
  const app = express();

  app.use(createHealthRouter(db));
  app.use(createLoginRouter(db, sessions));

  app.use(authenticate(sessions));
  app.use(express.json());

  app.use(createMeRouter());
  app.use(createLogoutRouter(sessions));
  app.use(createEmployeesRouter(db));
  app.use(createProductsRouter(stock));
  app.use(createMovementsRouter(stock));
  app.use(createStockLevelsRouter(stock));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not Found' });
  });

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (isBodyParseError(err)) {
      res.status(400).json({ error: 'Validation failed', details: { body: 'Invalid JSON' } });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  };
  app.use(errorHandler);

  return app;
}

function isBodyParseError(err: unknown): boolean {
  return (err as { type?: unknown } | null)?.type === 'entity.parse.failed';
}
