import { z } from 'zod';
import { employees } from '../db/schema.js';

export interface Employee {
  id: number;
  email: string;
  name: string;
}

export const employeeColumns = {
  id: employees.id,
  email: employees.email,
  name: employees.name,
};

export const employeeEmailSchema = z
  .string()
  .trim()
  .pipe(z.email())
  .transform((email) => email.toLowerCase());
