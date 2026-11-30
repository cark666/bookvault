import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { connectDb, createDbCheck, disconnectDb } from './db.js';

let memory: MongoMemoryServer;

beforeAll(async () => {
  memory = await MongoMemoryServer.create();
  await connectDb(memory.getUri());
}, 120_000);

afterAll(async () => {
  await disconnectDb();
  await memory.stop();
});

describe('conexión real con MongoDB', () => {
  it('hace ping y devuelve true con la base levantada', async () => {
    await expect(createDbCheck(2000)()).resolves.toBe(true);
  });
});
