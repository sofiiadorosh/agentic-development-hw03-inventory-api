import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { employees } from '../db/schema.js';
import { employeeColumns, type Employee } from '../employees/employee.js';
import { hashPassword, verifyPassword } from './password.js';

const dummyPasswordHash = hashPassword('not-a-real-password');

export async function verifyCredentials(
  db: Db,
  email: string,
  password: string,
): Promise<Employee | null> {
  const row = db
    .select({ employee: employeeColumns, passwordHash: employees.passwordHash })
    .from(employees)
    .where(eq(employees.email, email))
    .get();

  const passwordMatches = await verifyPassword(
    password,
    row?.passwordHash ?? (await dummyPasswordHash),
  );
  return row && passwordMatches ? row.employee : null;
}
