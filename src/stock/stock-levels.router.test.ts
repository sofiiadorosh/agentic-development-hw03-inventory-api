import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from '../db/client.js';
import { createTestApp, createTestEmployee, getAs, signIn } from '../test/helpers.js';

const FLOUR = { name: 'Wheat flour', sku: 'FL-1', unit: 'kg' };

describe('GET /stock-levels', () => {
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

  async function registerProduct(body: object) {
    const response = await request(app)
      .post('/products')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    if (response.status !== 201) throw new Error(`Product setup failed with ${response.status}`);
    return response.body as { id: number };
  }

  async function recordMovement(
    productId: number,
    path: 'receipts' | 'write-offs',
    quantity: number,
  ) {
    const response = await request(app)
      .post(`/products/${productId}/${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity });
    if (response.status !== 201) throw new Error(`Movement setup failed with ${response.status}`);
  }

  it('lists a Product that has never had a movement with a Stock Level of zero', async () => {
    await registerProduct(FLOUR);

    const response = await getAs(app, '/stock-levels', token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      { product: { id: 1, name: 'Wheat flour', sku: 'FL-1', unit: 'kg' }, stockLevel: 0 },
    ]);
  });

  it('reflects every recorded Receipt and Write-off, adding fractional quantities exactly, next to Products without movements', async () => {
    const flour = await registerProduct(FLOUR);
    const milk = await registerProduct({ name: 'Milk', sku: 'MI-1', unit: 'l' });
    await recordMovement(flour.id, 'receipts', 0.1);
    await recordMovement(flour.id, 'receipts', 0.2);
    await recordMovement(milk.id, 'receipts', 10);
    await recordMovement(milk.id, 'write-offs', 2.125);
    await registerProduct({ name: 'Sugar', sku: 'SU-1', unit: 'kg' });

    const response = await getAs(app, '/stock-levels', token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      { product: { id: 1, name: 'Wheat flour', sku: 'FL-1', unit: 'kg' }, stockLevel: 0.3 },
      { product: { id: 2, name: 'Milk', sku: 'MI-1', unit: 'l' }, stockLevel: 7.875 },
      { product: { id: 3, name: 'Sugar', sku: 'SU-1', unit: 'kg' }, stockLevel: 0 },
    ]);
  });

  it('sorts the entries by SKU', async () => {
    await registerProduct({ name: 'Sugar', sku: 'SU-1', unit: 'kg' });
    await registerProduct({ name: 'Apples', sku: 'ap-2', unit: 'pcs' });
    await registerProduct(FLOUR);

    const response = await getAs(app, '/stock-levels', token);

    expect(response.status).toBe(200);
    expect(response.body.map((entry: { product: { sku: string } }) => entry.product.sku)).toEqual([
      'AP-2',
      'FL-1',
      'SU-1',
    ]);
  });

  it('returns an empty array when there are no Products', async () => {
    const response = await getAs(app, '/stock-levels', token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it.each([
    ['no token', null],
    ['an unknown token', 'not-a-real-token'],
  ])('answers 401 with %s', async (_label, as) => {
    await registerProduct(FLOUR);

    const req = request(app).get('/stock-levels');
    if (as !== null) req.set('Authorization', `Bearer ${as}`);
    const response = await req;

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Unauthorized' });
  });
});
