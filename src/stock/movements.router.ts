import { Router } from 'express';
import { z } from 'zod';
import { currentEmployee } from '../auth/authenticate.js';
import type { Stock } from './stock.js';

export function createMovementsRouter(stock: Stock): Router {
  const router = Router();

  router.post('/products/:id/receipts', (req, res) => {
    const result = stock.recordReceipt(req.params.id, req.body, currentEmployee(req));
    if (result.ok) {
      res.status(201).json(result.movement);
    } else if (result.reason === 'product-not-found') {
      res.status(404).json({ error: 'Product not found' });
    } else {
      res.status(400).json({ error: 'Validation failed', details: z.flattenError(result.error) });
    }
  });

  return router;
}
