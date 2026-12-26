import { Router } from 'express';
import type { Stock } from './stock.js';

export function createStockLevelsRouter(stock: Stock): Router {
  const router = Router();

  router.get('/stock-levels', (_req, res) => {
    res.status(200).json(stock.listStockLevels());
  });

  return router;
}
