import express, { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { employeeEmailSchema } from '../employees/employee.js';
import { verifyCredentials } from './credentials.js';
import type { SessionStore } from './sessions.js';

const loginSchema = z.object({
  email: employeeEmailSchema,
  password: z.string().min(1),
});

export function createLoginRouter(db: Db, sessions: SessionStore): Router {
  const router = Router();

  router.post('/auth/login', express.json(), async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: z.flattenError(parsed.error) });
      return;
    }

    const employee = await verifyCredentials(db, parsed.data.email, parsed.data.password);
    if (!employee) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const { token, expiresAt } = sessions.start(employee.id);
    res.status(200).json({ token, expiresAt: expiresAt.toISOString(), employee });
  });

  return router;
}
