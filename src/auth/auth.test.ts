import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDatabase, type Database } from '../db/client.js';
import { createTestApp, createTestEmployee, getAs, signIn } from '../test/helpers.js';

describe('authentication', () => {
  let database: Database;
  let currentTime: Date;
  let app: Express;

  beforeEach(async () => {
    database = createDatabase(':memory:');
    currentTime = new Date('2026-03-02T09:00:00.000Z');
    app = createTestApp(database.db, () => currentTime);
    await createTestEmployee(database.db);
  });

  afterEach(() => {
    database.sqlite.close();
  });

  function login(email = 'olena@shop.com', password = 'correct-horse') {
    return request(app).post('/auth/login').send({ email, password });
  }

  describe('POST /auth/login', () => {
    it('returns a token, its expiry and the Employee', async () => {
      const response = await login();

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
        expiresAt: '2026-03-02T17:00:00.000Z',
        employee: { id: 1, email: 'olena@shop.com', name: 'Olena' },
      });
    });

    it('matches the email regardless of letter case', async () => {
      const response = await login('Olena@Shop.COM');

      expect(response.status).toBe(200);
      expect(response.body.employee.email).toBe('olena@shop.com');
    });

    it.each([
      ['a wrong password', 'olena@shop.com', 'wrong-horse'],
      ['an unknown email', 'taras@shop.com', 'correct-horse'],
    ])('rejects %s with the same error', async (_label, email, password) => {
      const response = await login(email, password);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Invalid email or password' });
    });

    it.each([
      ['an empty body', {}],
      ['a missing password', { email: 'olena@shop.com' }],
      ['an email that is not an email', { email: 'olena', password: 'correct-horse' }],
      ['a password that is not a string', { email: 'olena@shop.com', password: 12345678 }],
    ])('rejects %s as a validation error', async (_label, body) => {
      const response = await request(app).post('/auth/login').send(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Validation failed', details: expect.anything() });
    });

    it('rejects a body that is not valid JSON as a validation error', async () => {
      const response = await request(app)
        .post('/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"email":');

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Validation failed', details: expect.anything() });
    });
  });

  describe('GET /auth/me', () => {
    it('returns the current Employee', async () => {
      const token = await signIn(app);

      const response = await getAs(app, '/auth/me', token);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, email: 'olena@shop.com', name: 'Olena' });
    });

    it('returns the Employee the token belongs to', async () => {
      await createTestEmployee(database.db, {
        email: 'taras@shop.com',
        name: 'Taras',
        password: 'battery-staple',
      });
      await signIn(app);
      const tarasToken = await signIn(app, 'taras@shop.com', 'battery-staple');

      const response = await getAs(app, '/auth/me', tarasToken);

      expect(response.body).toEqual({ id: 2, email: 'taras@shop.com', name: 'Taras' });
    });
  });

  describe('POST /auth/logout', () => {
    function logout(token: string) {
      return request(app).post('/auth/logout').set('Authorization', `Bearer ${token}`);
    }

    it('ends the Session and answers 204 with no body', async () => {
      const token = await signIn(app);

      const response = await logout(token);

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      const me = await getAs(app, '/auth/me', token);
      expect(me.status).toBe(401);
      expect(me.body).toEqual({ error: 'Unauthorized' });
    });

    it('rejects a second logout with the same token', async () => {
      const token = await signIn(app);
      await logout(token);

      const response = await logout(token);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
    });

    it("keeps the Employee's other Sessions working", async () => {
      const scanner = await signIn(app);
      const laptop = await signIn(app);

      await logout(scanner);

      const response = await getAs(app, '/auth/me', laptop);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, email: 'olena@shop.com', name: 'Olena' });
    });

    it('rejects a logout without a token', async () => {
      const response = await request(app).post('/auth/logout');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
    });

    it('rejects a logout with a token that was never issued', async () => {
      const response = await logout('bm90LWEtcmVhbC10b2tlbg');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
    });

    it('leaves the Session working after a rejected logout', async () => {
      const token = await signIn(app);
      await request(app).post('/auth/logout');

      const response = await getAs(app, '/auth/me', token);

      expect(response.status).toBe(200);
    });
  });

  describe('Session expiry', () => {
    it('accepts the token just before the Session expires', async () => {
      const token = await signIn(app);
      currentTime = new Date('2026-03-02T16:59:59.999Z');

      const response = await getAs(app, '/auth/me', token);

      expect(response.status).toBe(200);
    });

    it('rejects the token once the Session has expired', async () => {
      const token = await signIn(app);
      currentTime = new Date('2026-03-02T17:00:00.000Z');

      const response = await getAs(app, '/auth/me', token);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
    });

    it('keeps rejecting an expired token after the clock is turned back', async () => {
      const token = await signIn(app);
      currentTime = new Date('2026-03-02T18:00:00.000Z');
      await getAs(app, '/auth/me', token);
      currentTime = new Date('2026-03-02T09:00:00.000Z');

      const response = await getAs(app, '/auth/me', token);

      expect(response.status).toBe(401);
    });

    it('does not extend the Session when it is used', async () => {
      const token = await signIn(app);
      currentTime = new Date('2026-03-02T16:00:00.000Z');
      await getAs(app, '/auth/me', token);
      currentTime = new Date('2026-03-02T17:00:00.000Z');

      const response = await getAs(app, '/auth/me', token);

      expect(response.status).toBe(401);
    });

    it('uses the configured Session lifetime', async () => {
      app = createApp({ db: database.db, sessionTtlHours: 0.5, now: () => currentTime });

      const response = await login();

      expect(response.body.expiresAt).toBe('2026-03-02T09:30:00.000Z');
    });
  });

  describe('Authorization header', () => {
    it.each([
      ['is missing', undefined],
      ['is empty', ''],
      ['uses another scheme', 'Basic b2xlbmE6Y29ycmVjdC1ob3JzZQ=='],
      ['has no token', 'Bearer '],
      ['has a token that was never issued', 'Bearer bm90LWEtcmVhbC10b2tlbg'],
    ])('is rejected when it %s', async (_label, header) => {
      await signIn(app);
      const req = request(app).get('/auth/me');
      if (header !== undefined) req.set('Authorization', header);

      const response = await req;

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
    });

    it('is rejected when there is extra text after the token', async () => {
      const token = await signIn(app);

      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${token} extra`);

      expect(response.status).toBe(401);
    });
  });

  describe('concurrent Sessions', () => {
    it('gives each login a new token and keeps the earlier ones working', async () => {
      const first = await signIn(app);
      const second = await signIn(app);

      expect(second).not.toBe(first);
      for (const token of [first, second]) {
        const response = await getAs(app, '/auth/me', token);
        expect(response.status).toBe(200);
      }
    });
  });

  describe('default-deny', () => {
    it('keeps GET /health public', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
    });

    it('rejects an unknown route without a token', async () => {
      const response = await request(app).get('/does-not-exist');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
    });

    it('answers 404 for an unknown route with a valid token', async () => {
      const token = await signIn(app);

      const response = await getAs(app, '/does-not-exist', token);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Not Found' });
    });

    it('rejects a protected route without a token before reading its body', async () => {
      const response = await request(app)
        .post('/does-not-exist')
        .set('Content-Type', 'application/json')
        .send('{"broken":');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
    });

    it('rejects other methods on the login path without a token', async () => {
      const response = await request(app).get('/auth/login');

      expect(response.status).toBe(401);
    });
  });
});
