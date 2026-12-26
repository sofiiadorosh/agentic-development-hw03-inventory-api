import { Router, type Response } from 'express';
import { z } from 'zod';
import { currentEmployee } from '../auth/authenticate.js';
import type { RecordMovementResult, Stock } from './stock.js';

export function createMovementsRouter(stock: Stock): Router {
  const router = Router();

  router.post('/products/:id/receipts', (req, res) => {
    const result = stock.recordReceipt(req.params.id, req.body, currentEmployee(req));
    sendMovementResult(res, result);
  });

  router.post('/products/:id/write-offs', (req, res) => {
    const result = stock.recordWriteOff(req.params.id, req.body, currentEmployee(req));
    sendMovementResult(res, result);
  });

  router.get('/products/:id/movements', (req, res) => {
    const result = stock.listMovements(req.params.id);
    if (result.ok) {
      res.status(200).json(result.movements);
    } else {
      res.status(404).json({ error: 'Product not found' });
    }
  });

  return router;
}

function sendMovementResult(res: Response, result: RecordMovementResult): void {
  if (result.ok) {
    res.status(201).json(result.movement);
  } else if (result.reason === 'product-not-found') {
    res.status(404).json({ error: 'Product not found' });
  } else if (result.reason === 'insufficient-stock') {
    res.status(409).json({ error: 'Insufficient stock', available: result.available });
  } else {
    res.status(400).json({ error: 'Validation failed', details: z.flattenError(result.error) });
  }
}
