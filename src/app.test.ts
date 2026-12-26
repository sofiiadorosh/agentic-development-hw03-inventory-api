import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createDatabase, type Database } from './db/client.js';

describe('unknown routes', () => {
  let database: Database;

  afterEach(() => {
    database?.sqlite.close();
  });

  it('respond 404 with a JSON error', async () => {
    database = createDatabase(':memory:');

    const response = await request(createApp({ db: database.db })).get('/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Not Found' });
  });
});
