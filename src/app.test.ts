import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from './db/client.js';
import { createTestApp, createTestEmployee, getAs, signIn } from './test/helpers.js';

describe('unknown routes', () => {
  let database: Database;

  afterEach(() => {
    database?.sqlite.close();
  });

  it('respond 401 without a token', async () => {
    database = createDatabase(':memory:');

    const response = await request(createTestApp(database.db)).get('/does-not-exist');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Unauthorized' });
  });

  it('respond 404 with a JSON error for a signed-in Employee', async () => {
    database = createDatabase(':memory:');
    await createTestEmployee(database.db);
    const app = createTestApp(database.db);
    const token = await signIn(app);

    const response = await getAs(app, '/does-not-exist', token);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Not Found' });
  });
});
