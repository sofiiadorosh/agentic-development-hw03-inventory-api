import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDatabase, type Database } from '../db/client.js';

describe('GET /health', () => {
  let database: Database;

  afterEach(() => {
    database?.sqlite.close();
  });

  it('responds 200 when the database is reachable', async () => {
    database = createDatabase(':memory:');

    const response = await request(createApp({ db: database.db })).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'ok' });
  });

  it('responds 503 when the database is unreachable', async () => {
    database = createDatabase(':memory:');
    database.sqlite.close();

    const response = await request(createApp({ db: database.db })).get('/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'error', database: 'error' });
  });
});
