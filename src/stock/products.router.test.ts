import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from '../db/client.js';
import { createTestApp, createTestEmployee, getAs, signIn } from '../test/helpers.js';

const FLOUR = { name: 'Wheat flour', sku: 'FL-1', unit: 'kg' };

describe('Products', () => {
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

  function registerProduct(body: object, { as = token }: { as?: string | null } = {}) {
    const req = request(app).post('/products');
    if (as !== null) req.set('Authorization', `Bearer ${as}`);
    return req.send(body);
  }

  describe('POST /products', () => {
    it('registers the Product with the SKU trimmed and uppercased and the name trimmed', async () => {
      const response = await registerProduct({
        name: '  Wheat flour ',
        sku: ' fl-1  ',
        unit: 'kg',
      });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 1, name: 'Wheat flour', sku: 'FL-1', unit: 'kg' });
    });

    it.each([
      ['the same SKU', 'FL-1'],
      ['a SKU that differs only in case', 'fl-1'],
      ['a SKU that differs only in surrounding spaces and case', '  Fl-1 '],
    ])('rejects %s as already in use', async (_label, sku) => {
      await registerProduct(FLOUR);

      const response = await registerProduct({ name: 'Rye flour', sku, unit: 'pack' });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: 'SKU already in use' });
    });

    it('lets two Products with different SKUs share a name', async () => {
      await registerProduct(FLOUR);

      const response = await registerProduct({ ...FLOUR, sku: 'FL-5' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 2, name: 'Wheat flour', sku: 'FL-5', unit: 'kg' });
    });

    it.each(['pcs', 'kg', 'g', 'l', 'ml', 'm', 'pack'])('accepts the Unit %s', async (unit) => {
      const response = await registerProduct({ ...FLOUR, unit });

      expect(response.status).toBe(201);
      expect(response.body.unit).toBe(unit);
    });

    it('accepts a name of exactly 200 characters', async () => {
      const response = await registerProduct({ ...FLOUR, name: 'a'.repeat(200) });

      expect(response.status).toBe(201);
    });

    it.each([
      ['an unknown Unit', { ...FLOUR, unit: 'box' }],
      ['a Unit in another case', { ...FLOUR, unit: 'KG' }],
      ['a missing Unit', { name: FLOUR.name, sku: FLOUR.sku }],
      ['a missing name', { sku: FLOUR.sku, unit: FLOUR.unit }],
      ['an empty name', { ...FLOUR, name: '' }],
      ['a name of only spaces', { ...FLOUR, name: '   ' }],
      ['a name longer than 200 characters', { ...FLOUR, name: 'a'.repeat(201) }],
      ['a missing SKU', { name: FLOUR.name, unit: FLOUR.unit }],
      ['a SKU of only spaces', { ...FLOUR, sku: '   ' }],
      ['a name that is not a string', { ...FLOUR, name: 42 }],
      ['an empty body', {}],
    ])('rejects %s as a validation error', async (_label, body) => {
      const response = await registerProduct(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Validation failed', details: expect.anything() });
    });

    it('rejects a body that is not valid JSON as a validation error', async () => {
      const response = await request(app)
        .post('/products')
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'application/json')
        .send('{"name":');

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Validation failed', details: expect.anything() });
    });
  });

  describe('GET /products/:id', () => {
    it('returns a newly registered Product with a Stock Level of zero', async () => {
      await registerProduct(FLOUR);
      await registerProduct({ name: 'Milk', sku: 'mk-1', unit: 'l' });

      const response = await getAs(app, '/products/2', token);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 2, name: 'Milk', sku: 'MK-1', unit: 'l', stockLevel: 0 });
    });

    it.each([
      ['an unknown id', '/products/99'],
      ['a non-numeric id', '/products/abc'],
      ['a zero id', '/products/0'],
      ['a negative id', '/products/-1'],
      ['a fractional id', '/products/1.5'],
      ['an id with trailing characters', '/products/1abc'],
    ])('answers 404 for %s', async (_label, path) => {
      await registerProduct(FLOUR);

      const response = await getAs(app, path, token);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Product not found' });
    });
  });

  describe('without a valid token', () => {
    const bearers: [string, () => Promise<string | null>][] = [
      ['without a token', async () => null],
      ['with a token that was never issued', async () => 'bm90LWEtcmVhbC10b2tlbg'],
      [
        'with a logged-out token',
        async () => {
          await request(app).post('/auth/logout').set('Authorization', `Bearer ${token}`);
          return token;
        },
      ],
    ];

    it.each(bearers)(
      'POST /products rejects a request %s and creates nothing',
      async (_label, bearer) => {
        const response = await registerProduct(FLOUR, { as: await bearer() });

        expect(response.status).toBe(401);
        expect(response.body).toEqual({ error: 'Unauthorized' });
        const freshToken = await signIn(app);
        const retry = await registerProduct(FLOUR, { as: freshToken });
        expect(retry.status).toBe(201);
        expect(retry.body.id).toBe(1);
      },
    );

    it.each(bearers)('GET /products/:id rejects a request %s', async (_label, bearer) => {
      await registerProduct(FLOUR);
      const as = await bearer();

      const req = request(app).get('/products/1');
      if (as !== null) req.set('Authorization', `Bearer ${as}`);
      const response = await req;

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Unauthorized' });
    });
  });
});
