import { Router } from 'express';
import { z } from 'zod';
import type { Stock } from './stock.js';

export function createProductsRouter(stock: Stock): Router {
  const router = Router();

  router.post('/products', (req, res) => {
    const result = stock.registerProduct(req.body);
    if (result.ok) {
      res.status(201).json(result.product);
    } else if (result.reason === 'sku-in-use') {
      res.status(409).json({ error: 'SKU already in use' });
    } else {
      res.status(400).json({ error: 'Validation failed', details: z.flattenError(result.error) });
    }
  });

  router.get('/products/:id', (req, res) => {
    const result = stock.findProduct(req.params.id);
    if (result.ok) {
      res.status(200).json({ ...result.product, stockLevel: result.stockLevel });
    } else {
      res.status(404).json({ error: 'Product not found' });
    }
  });

  return router;
}
