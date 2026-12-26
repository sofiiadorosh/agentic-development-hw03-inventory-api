import { Router } from 'express';
import { currentSessionId } from './authenticate.js';
import type { SessionStore } from './sessions.js';

export function createLogoutRouter(sessions: SessionStore): Router {
  const router = Router();

  router.post('/auth/logout', (req, res) => {
    sessions.end(currentSessionId(req));
    res.status(204).end();
  });

  return router;
}
