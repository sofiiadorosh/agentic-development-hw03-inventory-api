import type { Request, RequestHandler } from 'express';
import type { Employee } from '../employees/employee.js';
import type { SessionStore } from './sessions.js';

declare module 'express-serve-static-core' {
  interface Request {
    employee?: Employee;
  }
}

const BEARER_PATTERN = /^Bearer ([A-Za-z0-9_-]+)$/;

export function authenticate(sessions: SessionStore): RequestHandler {
  return (req, res, next) => {
    const token = BEARER_PATTERN.exec(req.get('Authorization') ?? '')?.[1];
    const employee = token === undefined ? null : sessions.findEmployeeOrDeleteExpired(token);
    if (!employee) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    req.employee = employee;
    next();
  };
}

export function currentEmployee(req: Request): Employee {
  if (!req.employee) throw new Error('currentEmployee called on an unauthenticated request');
  return req.employee;
}
