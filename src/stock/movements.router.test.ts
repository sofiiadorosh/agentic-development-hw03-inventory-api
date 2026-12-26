import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from '../db/client.js';
import { createTestApp, createTestEmployee, getAs, signIn } from '../test/helpers.js';

const FLOUR = { name: 'Wheat flour', sku: 'FL-1', unit: 'kg' };
const NOW = new Date('2026-03-14T09:26:53.589Z');
const TARAS = { email: 'taras@shop.com', name: 'Taras', password: 'battery-staple' };

describe('Stock Movements', () => {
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

  type MovementPath = 'receipts' | 'write-offs';
  type RecordOptions = { as?: string | null; productId?: number | string };

  function record(
    path: MovementPath,
    body: object,
    { as = token, productId = 1 }: RecordOptions = {},
  ) {
    const req = request(app).post(`/products/${productId}/${path}`);
    if (as !== null) req.set('Authorization', `Bearer ${as}`);
    return req.send(body);
  }

  function recordReceipt(body: object, options?: RecordOptions) {
    return record('receipts', body, options);
  }

  function recordWriteOff(body: object, options?: RecordOptions) {
    return record('write-offs', body, options);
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

  describe('POST /products/:id/write-offs', () => {
    it('records the Write-off and returns it as stored', async () => {
      await recordReceipt({ quantity: 12 });

      const response = await recordWriteOff({ quantity: 2.5, note: 'Damaged' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: 2,
        type: 'write-off',
        quantity: 2.5,
        note: 'Damaged',
        recordedAt: '2026-03-14T09:26:53.589Z',
        recordedBy: { id: 1, name: 'Olena' },
      });
    });

    it('lowers the Stock Level by the quantity', async () => {
      await recordReceipt({ quantity: 1 });

      await recordWriteOff({ quantity: 0.7 });

      expect(await stockLevel()).toBe(0.3);
    });

    it('refuses a Write-off greater than the Stock Level and records nothing', async () => {
      await recordReceipt({ quantity: 2.5 });

      const response = await recordWriteOff({ quantity: 2.501 });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: 'Insufficient stock', available: 2.5 });
      expect(await stockLevel()).toBe(2.5);
    });

    it('refuses a Write-off on a Product with no movements with nothing available', async () => {
      const response = await recordWriteOff({ quantity: 1 });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: 'Insufficient stock', available: 0 });
      expect(await stockLevel()).toBe(0);
    });

    it('accepts a Write-off of exactly the Stock Level and leaves zero', async () => {
      await recordReceipt({ quantity: 0.1 });
      await recordReceipt({ quantity: 0.2 });

      const response = await recordWriteOff({ quantity: 0.3 });

      expect(response.status).toBe(201);
      expect(await stockLevel()).toBe(0);
    });

    it('lets only one of two parallel Write-offs through when together they exceed the Stock Level', async () => {
      await recordReceipt({ quantity: 10 });

      const responses = await Promise.all([
        recordWriteOff({ quantity: 6 }),
        recordWriteOff({ quantity: 6 }),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      expect(responses.find((response) => response.status === 409)?.body).toEqual({
        error: 'Insufficient stock',
        available: 4,
      });
      expect(await stockLevel()).toBe(4);
    });

    it('records the Employee whose Session sent the request, whatever the body says', async () => {
      await createTestEmployee(database.db, TARAS);
      const tarasToken = await signIn(app, TARAS.email, TARAS.password);
      await recordReceipt({ quantity: 5 });

      const response = await recordWriteOff(
        { quantity: 1, recordedBy: { id: 1, name: 'Olena' }, recordedAt: '2000-01-01T00:00:00Z' },
        { as: tarasToken },
      );

      expect(response.status).toBe(201);
      expect(response.body.recordedBy).toEqual({ id: 2, name: 'Taras' });
      expect(response.body.recordedAt).toBe('2026-03-14T09:26:53.589Z');
    });

    it.each([
      ['a zero quantity', { quantity: 0 }],
      ['a negative quantity', { quantity: -1 }],
      ['a quantity with 4 decimal places', { quantity: 1.0001 }],
      ['a quantity given as a string', { quantity: '5' }],
      ['a missing quantity', {}],
      ['a note longer than 500 characters', { quantity: 1, note: 'a'.repeat(501) }],
    ])('rejects %s as a validation error and records nothing', async (_label, body) => {
      await recordReceipt({ quantity: 5 });

      const response = await recordWriteOff(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Validation failed', details: expect.anything() });
      expect(await stockLevel()).toBe(5);
    });

    it('returns the note as null when it is empty after trimming', async () => {
      await recordReceipt({ quantity: 5 });

      const response = await recordWriteOff({ quantity: 1, note: '   ' });

      expect(response.status).toBe(201);
      expect(response.body.note).toBeNull();
    });

    it.each([
      ['an unknown id', 99],
      ['a non-numeric id', 'abc'],
    ])('answers 404 for %s', async (_label, productId) => {
      const response = await recordWriteOff({ quantity: 1 }, { productId });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Product not found' });
    });

    it('rejects a request without a token and records nothing', async () => {
      await recordReceipt({ quantity: 5 });

      const response = await recordWriteOff({ quantity: 1 }, { as: null });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
      expect(await stockLevel()).toBe(5);
    });
  });

  describe('who recorded it', () => {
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

  describe('GET /products/:id/movements', () => {
    function history(productId: number | string = 1, as: string | null = token) {
      const req = request(app).get(`/products/${productId}/movements`);
      if (as !== null) req.set('Authorization', `Bearer ${as}`);
      return req;
    }

    it('returns an empty array for a Product with no movements', async () => {
      const response = await history();

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    it.each([
      ['an unknown id', 999],
      ['an id that is not a positive integer', 'abc'],
    ])('answers 404 for %s', async (_label, productId) => {
      const response = await history(productId);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Product not found' });
    });

    it('lists Receipts and Write-offs newest first, each with who recorded it and the Stock Level right after it', async () => {
      await createTestEmployee(database.db, TARAS);
      const tarasToken = await signIn(app, TARAS.email, TARAS.password);

      await recordReceipt({ quantity: 10, note: 'Delivery note 4711' });
      await recordWriteOff({ quantity: 2.5, note: 'Damaged' }, { as: tarasToken });
      await recordReceipt({ quantity: 0.125 }, { as: tarasToken });
      await recordWriteOff({ quantity: 7.625 });

      const response = await history();

      const olena = { id: 1, name: 'Olena' };
      const taras = { id: 2, name: 'Taras' };
      const recordedAt = '2026-03-14T09:26:53.589Z';
      expect(response.status).toBe(200);
      expect(response.body).toEqual([
        {
          id: 4,
          type: 'write-off',
          quantity: 7.625,
          note: null,
          recordedAt,
          recordedBy: olena,
          stockLevelAfter: 0,
        },
        {
          id: 3,
          type: 'receipt',
          quantity: 0.125,
          note: null,
          recordedAt,
          recordedBy: taras,
          stockLevelAfter: 7.625,
        },
        {
          id: 2,
          type: 'write-off',
          quantity: 2.5,
          note: 'Damaged',
          recordedAt,
          recordedBy: taras,
          stockLevelAfter: 7.5,
        },
        {
          id: 1,
          type: 'receipt',
          quantity: 10,
          note: 'Delivery note 4711',
          recordedAt,
          recordedBy: olena,
          stockLevelAfter: 10,
        },
      ]);
    });

    it('leaves out a refused Write-off, so the newest entry shows the current Stock Level', async () => {
      await recordReceipt({ quantity: 3 });
      const refused = await recordWriteOff({ quantity: 5 });
      await recordWriteOff({ quantity: 1 });

      const response = await history();

      expect(refused.status).toBe(409);
      expect(response.status).toBe(200);
      expect(
        response.body.map((entry: { type: string; quantity: number; stockLevelAfter: number }) => [
          entry.type,
          entry.quantity,
          entry.stockLevelAfter,
        ]),
      ).toEqual([
        ['write-off', 1, 2],
        ['receipt', 3, 3],
      ]);
      expect(await stockLevel()).toBe(2);
    });

    it('lists only the movements of the requested Product', async () => {
      await request(app)
        .post('/products')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Milk', sku: 'MI-1', unit: 'l' });
      await recordReceipt({ quantity: 4 });
      await recordReceipt({ quantity: 9 }, { productId: 2 });

      const response = await history(1);

      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(1);
      expect(response.body[0]).toMatchObject({ quantity: 4, stockLevelAfter: 4 });
    });

    it.each([
      ['without a token', null],
      ['with a token that was never issued', 'bm90LWEtcmVhbC10b2tlbg'],
    ])('answers 401 %s', async (_label, bearer) => {
      await recordReceipt({ quantity: 1 });

      const response = await history(1, bearer);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
    });
  });
});
