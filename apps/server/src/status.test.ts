import { statusPath, statusResponse } from '@thumbsy/contract';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp } from './app';
import { connectDatabase } from './database';

const { db, close } = connectDatabase(inject('databaseUrl'));
const app = createApp({ db });

afterAll(close);

describe(`GET ${statusPath}`, () => {
  it('answers with what MariaDB reports about itself', async () => {
    const response = await app.request(statusPath);

    expect(response.status).toBe(200);
    const body = statusResponse.parse(await response.json());
    expect(body.databaseVersion).toMatch(/MariaDB/);
  });
});
