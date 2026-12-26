import { z } from 'zod';
import type { Db } from '../db/client.js';
import { employees } from '../db/schema.js';
import { hashPassword } from '../auth/password.js';
import { employeeColumns, employeeEmailSchema, type Employee } from './employee.js';

const MIN_PASSWORD_LENGTH = 8;

const newEmployeeSchema = z.object({
  email: employeeEmailSchema,
  name: z.string().trim().min(1, 'Name must not be empty'),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`),
});

export type CreateEmployeeResult =
  | { ok: true; employee: Employee }
  | { ok: false; reason: 'invalid-input'; error: z.ZodError }
  | { ok: false; reason: 'email-in-use' };

export async function createEmployee(db: Db, input: unknown): Promise<CreateEmployeeResult> {
  const parsed = newEmployeeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: 'invalid-input', error: parsed.error };

  const { email, name, password } = parsed.data;
  const passwordHash = await hashPassword(password);

  try {
    const [employee] = db
      .insert(employees)
      .values({ email, name, passwordHash })
      .returning(employeeColumns)
      .all();
    if (!employee) throw new Error('Insert returned no row');
    return { ok: true, employee };
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, reason: 'email-in-use' };
    throw err;
  }
}

function isUniqueViolation(err: unknown): boolean {
  for (let e: unknown = err; e instanceof Error; e = e.cause) {
    if ((e as { code?: unknown }).code === 'SQLITE_CONSTRAINT_UNIQUE') return true;
  }
  return false;
}
