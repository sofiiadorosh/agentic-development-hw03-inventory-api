import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { employees, sessions } from '../db/schema.js';
import { employeeColumns, type Employee } from '../employees/employee.js';

const TOKEN_BYTES = 32;
const HOUR_MS = 60 * 60 * 1000;

export interface SessionPolicy {
  ttlHours: number;
  now: () => Date;
}

export interface NewSession {
  token: string;
  expiresAt: Date;
}

export interface ActiveSession {
  sessionId: number;
  employee: Employee;
}

export interface SessionStore {
  start(employeeId: number): NewSession;
  findActiveSessionOrDeleteExpired(token: string): ActiveSession | null;
  end(sessionId: number): void;
}

export function createSessionStore(db: Db, { ttlHours, now }: SessionPolicy): SessionStore {
  return {
    start(employeeId) {
      const token = randomBytes(TOKEN_BYTES).toString('base64url');
      const createdAt = now();
      const expiresAt = new Date(createdAt.getTime() + ttlHours * HOUR_MS);

      db.insert(sessions)
        .values({ tokenHash: hashToken(token), employeeId, createdAt, expiresAt })
        .run();

      return { token, expiresAt };
    },

    findActiveSessionOrDeleteExpired(token) {
      const row = db
        .select({
          session: { id: sessions.id, expiresAt: sessions.expiresAt },
          employee: employeeColumns,
        })
        .from(sessions)
        .innerJoin(employees, eq(sessions.employeeId, employees.id))
        .where(eq(sessions.tokenHash, hashToken(token)))
        .get();
      if (!row) return null;

      if (row.session.expiresAt.getTime() <= now().getTime()) {
        db.delete(sessions).where(eq(sessions.id, row.session.id)).run();
        return null;
      }

      return { sessionId: row.session.id, employee: row.employee };
    },

    end(sessionId) {
      db.delete(sessions).where(eq(sessions.id, sessionId)).run();
    },
  };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
