import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from '../db/client.js';
import { createTestApp, createTestEmployee, getAs, signIn } from '../test/helpers.js';

const FLOUR = { name: 'Wheat flour', sku: 'FL-1', unit: 'kg' };
const NOW = new Date('2026-03-14T09:26:53.589Z');

describe('Receipts', () => {
  let database: Database;
  let app: Express;
  let token: string;

  beforeEach(async () => {
    database = createDatabase(':memory:');
    app = createTestApp(database.db, () => NOW);
    await createTestEmployee(database.db);
    token = await signIn(app);
    const product = await request(app)
      .post('/products')
      .set('Authorization', `Bearer ${token}`)
      .send(FLOUR);
    if (product.status !== 201) throw new Error(`Product setup failed with ${product.status}`);
  });

  afterEach(() => {
    database.sqlite.close();
  });

  function recordReceipt(
    body: object,
    { as = token, productId = 1 }: { as?: string | null; productId?: number | string } = {},
  ) {
    const req = request(app).post(`/products/${productId}/receipts`);
    if (as !== null) req.set('Authorization', `Bearer ${as}`);
    return req.send(body);
  }

  async function stockLevel(productId = 1) {
    const response = await getAs(app, `/products/${productId}`, token);
    return response.body.stockLevel as number;
  }

  describe('POST /products/:id/receipts', () => {
    it('records the Receipt and returns it as stored', async () => {
      const response = await recordReceipt({ quantity: 12, note: 'Delivery note 4711' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: 1,
        type: 'receipt',
        quantity: 12,
        note: 'Delivery note 4711',
        recordedAt: '2026-03-14T09:26:53.589Z',
        recordedBy: { id: 1, name: 'Olena' },
      });
    });

    it('grows the Stock Level by the quantity of each Receipt', async () => {
      await recordReceipt({ quantity: 12 });
      await recordReceipt({ quantity: 2.5 });

      expect(await stockLevel()).toBe(14.5);
    });

    it('adds fractional quantities exactly', async () => {
      await recordReceipt({ quantity: 0.1 });
      await recordReceipt({ quantity: 0.2 });

      expect(await stockLevel()).toBe(0.3);
    });

    it('counts only the Receipts of the Product itself', async () => {
      await request(app)
        .post('/products')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Milk', sku: 'MK-1', unit: 'l' });
      await recordReceipt({ quantity: 3 }, { productId: 1 });
      await recordReceipt({ quantity: 0.125 }, { productId: 2 });

      expect(await stockLevel(1)).toBe(3);
      expect(await stockLevel(2)).toBe(0.125);
    });

    it('returns the note trimmed', async () => {
      const response = await recordReceipt({ quantity: 1, note: '  Damaged box  ' });

      expect(response.status).toBe(201);
      expect(response.body.note).toBe('Damaged box');
    });

    it('accepts a note of exactly 500 characters', async () => {
      const response = await recordReceipt({ quantity: 1, note: 'a'.repeat(500) });

      expect(response.status).toBe(201);
      expect(response.body.note).toBe('a'.repeat(500));
    });

    it.each([
      ['missing', { quantity: 1 }],
      ['empty', { quantity: 1, note: '' }],
      ['only spaces', { quantity: 1, note: '   ' }],
    ])('returns the note as null when it is %s', async (_label, body) => {
      const response = await recordReceipt(body);

      expect(response.status).toBe(201);
      expect(response.body.note).toBeNull();
    });

    it.each([0.001, 1.005, 123456.789])(
      'accepts the quantity %s with up to 3 decimal places exactly',
      async (quantity) => {
        const response = await recordReceipt({ quantity });

        expect(response.status).toBe(201);
        expect(response.body.quantity).toBe(quantity);
        expect(await stockLevel()).toBe(quantity);
      },
    );

    it.each([
      ['a zero quantity', { quantity: 0 }],
      ['a negative quantity', { quantity: -1 }],
      ['a quantity with 4 decimal places', { quantity: 1.0001 }],
      ['a quantity smaller than a thousandth', { quantity: 0.0004 }],
      ['a quantity too large to store exactly', { quantity: 1e16 }],
      ['a quantity given as a string', { quantity: '5' }],
      ['a missing quantity', {}],
      ['a note that is not a string', { quantity: 1, note: 42 }],
      ['a note longer than 500 characters', { quantity: 1, note: 'a'.repeat(501) }],
    ])('rejects %s as a validation error and records nothing', async (_label, body) => {
      const response = await recordReceipt(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Validation failed', details: expect.anything() });
      expect(await stockLevel()).toBe(0);
    });

    it('rejects a quantity too large to be a finite number', async () => {
      const response = await request(app)
        .post('/products/1/receipts')
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'application/json')
        .send('{"quantity":1e999}');

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Validation failed', details: expect.anything() });
      expect(await stockLevel()).toBe(0);
    });

    it.each([
      ['an unknown id', 99],
      ['a non-numeric id', 'abc'],
      ['a zero id', 0],
    ])('answers 404 for %s', async (_label, productId) => {
      const response = await recordReceipt({ quantity: 1 }, { productId });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Product not found' });
    });
  });

  describe('who recorded it', () => {
    const TARAS = { email: 'taras@shop.com', name: 'Taras', password: 'battery-staple' };

    it('is the Employee whose Session sent the request, whatever the body says', async () => {
      await createTestEmployee(database.db, TARAS);
      const tarasToken = await signIn(app, TARAS.email, TARAS.password);
      const spoofed = { recordedBy: { id: 1, name: 'Olena' }, recordedAt: '2000-01-01T00:00:00Z' };

      const byTaras = await recordReceipt({ quantity: 1, ...spoofed }, { as: tarasToken });
      const byOlena = await recordReceipt(
        { quantity: 1, recordedBy: { id: 2, name: 'Taras' } },
        { as: token },
      );

      expect(byTaras.status).toBe(201);
      expect(byTaras.body.recordedBy).toEqual({ id: 2, name: 'Taras' });
      expect(byTaras.body.recordedAt).toBe('2026-03-14T09:26:53.589Z');
      expect(byOlena.status).toBe(201);
      expect(byOlena.body.recordedBy).toEqual({ id: 1, name: 'Olena' });
    });
  });

  describe('without a valid token', () => {
    it.each<[string, () => Promise<string | null>]>([
      ['without a token', async () => null],
      ['with a token that was never issued', async () => 'bm90LWEtcmVhbC10b2tlbg'],
      [
        'with a logged-out token',
        async () => {
          const loggedOut = await signIn(app);
          await request(app).post('/auth/logout').set('Authorization', `Bearer ${loggedOut}`);
          return loggedOut;
        },
      ],
    ])('rejects a request %s and records nothing', async (_label, bearer) => {
      const response = await recordReceipt({ quantity: 5 }, { as: await bearer() });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
      expect(await stockLevel()).toBe(0);
    });
  });
});
