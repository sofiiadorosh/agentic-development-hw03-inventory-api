import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { createEmployee } from './create-employee.js';

export function createEmployeesRouter(db: Db): Router {
  const router = Router();

  router.post('/employees', async (req, res) => {
    const result = await createEmployee(db, req.body);
    if (result.ok) {
      res.status(201).json(result.employee);
    } else if (result.reason === 'email-in-use') {
      res.status(409).json({ error: 'Email already in use' });
    } else {
      res.status(400).json({ error: 'Validation failed', details: z.flattenError(result.error) });
    }
  });

  return router;
}
