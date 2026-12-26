import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../app.js';
import type { Db } from '../db/client.js';
import { createEmployee } from '../employees/create-employee.js';

export const OLENA = { email: 'olena@shop.com', name: 'Olena', password: 'correct-horse' };

export function createTestApp(db: Db, now?: () => Date): Express {
  return createApp({ db, sessionTtlHours: 8, now });
}

export async function createTestEmployee(db: Db, input = OLENA): Promise<void> {
  const result = await createEmployee(db, input);
  if (!result.ok) throw new Error(`Could not create test Employee ${input.email}`);
}

export async function signIn(app: Express, email = OLENA.email, password = OLENA.password) {
  const response = await request(app).post('/auth/login').send({ email, password });
  if (response.status !== 200) throw new Error(`Sign-in failed with ${response.status}`);
  return response.body.token as string;
}

export function getAs(app: Express, path: string, token: string) {
  return request(app).get(path).set('Authorization', `Bearer ${token}`);
}
