import { sql } from 'drizzle-orm';
import { Router } from 'express';
import type { Db } from '../db/client.js';

export function createHealthRouter(db: Db): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    try {
      db.get(sql`select 1`);
      res.status(200).json({ status: 'ok', database: 'ok' });
    } catch {
      res.status(503).json({ status: 'error', database: 'error' });
    }
  });

  return router;
}
