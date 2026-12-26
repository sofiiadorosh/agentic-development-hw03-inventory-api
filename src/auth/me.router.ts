import { Router } from 'express';
import { currentEmployee } from './authenticate.js';

export function createMeRouter(): Router {
  const router = Router();

  router.get('/auth/me', (req, res) => {
    res.status(200).json(currentEmployee(req));
  });

  return router;
}
