import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from '../db/client.js';
import { createTestApp, createTestEmployee, OLENA, signIn } from '../test/helpers.js';

const TARAS = { email: 'Taras@Shop.COM', name: 'Taras', password: 'battery-staple' };

describe('POST /employees', () => {
  let database: Database;
  let app: Express;
  let token: string;

  beforeEach(async () => {
    database = createDatabase(':memory:');
    app = createTestApp(database.db);
    await createTestEmployee(database.db);
    token = await signIn(app);
  });

  afterEach(() => {
    database.sqlite.close();
  });

  function addEmployee(body: object, { as = token }: { as?: string | null } = {}) {
    const req = request(app).post('/employees');
    if (as !== null) req.set('Authorization', `Bearer ${as}`);
    return req.send(body);
  }

  it('creates the Employee and returns it with the email lowercased', async () => {
    const response = await addEmployee(TARAS);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ id: 2, email: 'taras@shop.com', name: 'Taras' });
  });

  it('lets the new Employee sign in straight away with the given password', async () => {
    await addEmployee(TARAS);

    const response = await request(app)
      .post('/auth/login')
      .send({ email: 'taras@shop.com', password: 'battery-staple' });

    expect(response.status).toBe(200);
    expect(response.body.employee).toEqual({ id: 2, email: 'taras@shop.com', name: 'Taras' });
  });

  it.each([
    ['the same email', 'taras@shop.com'],
    ['an email that differs only in case', 'TARAS@shop.com'],
    ["the signed-in Employee's own email", OLENA.email.toUpperCase()],
  ])('rejects %s as already in use', async (_label, email) => {
    await addEmployee(TARAS);

    const response = await addEmployee({ ...TARAS, email, name: 'Someone else' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: 'Email already in use' });
  });

  it.each([
    ['an email that is not an email', { ...TARAS, email: 'taras' }],
    ['an empty name', { ...TARAS, name: '' }],
    ['a name of only spaces', { ...TARAS, name: '   ' }],
    ['a password shorter than 8 characters', { ...TARAS, password: 'seven77' }],
    ['a missing email', { name: TARAS.name, password: TARAS.password }],
    ['a missing name', { email: TARAS.email, password: TARAS.password }],
    ['a missing password', { email: TARAS.email, name: TARAS.name }],
    ['an empty body', {}],
  ])('rejects %s as a validation error', async (_label, body) => {
    const response = await addEmployee(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Validation failed', details: expect.anything() });
  });

  it.each([
    ['without a token', () => null],
    ['with a token that was never issued', () => 'bm90LWEtcmVhbC10b2tlbg'],
    [
      'with a logged-out token',
      async () => {
        await request(app).post('/auth/logout').set('Authorization', `Bearer ${token}`);
        return token;
      },
    ],
  ])('rejects a request %s and creates nothing', async (_label, getBearer) => {
    const response = await addEmployee(TARAS, { as: await getBearer() });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Unauthorized' });
    const login = await request(app)
      .post('/auth/login')
      .send({ email: 'taras@shop.com', password: 'battery-staple' });
    expect(login.status).toBe(401);
  });

  it('rejects a body that is not valid JSON as a validation error', async () => {
    const response = await request(app)
      .post('/employees')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Validation failed', details: expect.anything() });
  });
});
