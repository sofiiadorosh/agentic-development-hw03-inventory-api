import { parseArgs } from 'node:util';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { createEmployee } from './create-employee.js';

const USAGE = 'Usage: npm run employee:create -- --email <email> --name <name>';

export interface CreateEmployeeCliDependencies {
  db: Db;
  args: string[];
  readPassword: () => Promise<string>;
  output: { write(chunk: string): unknown };
}

export async function runCreateEmployeeCli({
  db,
  args,
  readPassword,
  output,
}: CreateEmployeeCliDependencies): Promise<number> {
  const fail = (message: string): number => {
    output.write(`Error: ${message}\n`);
    return 1;
  };

  let values: { email?: string; name?: string };
  try {
    ({ values } = parseArgs({
      args,
      options: { email: { type: 'string' }, name: { type: 'string' } },
      strict: true,
      allowPositionals: false,
    }));
  } catch (err) {
    return fail(`${(err as Error).message}\n${USAGE}`);
  }
  if (values.email === undefined || values.name === undefined) {
    return fail(`--email and --name are required\n${USAGE}`);
  }

  const password = await readPassword();
  const result = await createEmployee(db, { email: values.email, name: values.name, password });

  if (!result.ok) {
    if (result.reason === 'email-in-use') return fail('Email already in use');
    return fail(`Invalid input\n${z.prettifyError(result.error)}`);
  }

  const { id, email, name } = result.employee;
  output.write(`Created Employee\n  id: ${id}\n  email: ${email}\n  name: ${name}\n`);
  return 0;
}
