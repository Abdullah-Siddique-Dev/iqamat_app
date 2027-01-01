import { errorResponseSchema, readinessSchema } from '@iqamat/contracts';
import express from 'express';
import { pino } from 'pino';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createTestApp } from '../test/testApp';
import { testDatabaseUrl } from '../test/testEnv';
import { createPool } from './db/pool';
import { errorHandler } from './http/errorHandler';

const logger = pino({ level: 'silent' });
const pool = createPool(testDatabaseUrl('TEST_DATABASE_URL'));
const deadPool = createPool('postgresql://nobody:none@127.0.0.1:1/none_test');
const { app } = createTestApp(pool, { corsOrigins: ['http://allowed.test'] });

afterAll(async () => {
  await Promise.all([pool.end(), deadPool.end()]);
});

describe('health', () => {
  it('reports a live process', async () => {
    await request(app).get('/healthz').expect(200, { data: { status: 'ok' } });
  });

  it('is ready when the database is migrated', async () => {
    const response = await request(app).get('/readyz').expect(200);
    expect(readinessSchema.parse(response.body).data.status).toBe('ready');
  });

  it('is alive but not ready when the database is down', async () => {
    const { app: offline } = createTestApp(deadPool);
    await request(offline).get('/healthz').expect(200);
    const response = await request(offline).get('/readyz').expect(503);
    expect(response.body).toEqual({ data: { status: 'not_ready' } });
  });
});

describe('errors', () => {
  it('answers an unknown path in the standard format', async () => {
    const response = await request(app).get('/nothing').expect(404);
    expect(errorResponseSchema.parse(response.body).error.code).toBe('not_found');
  });

  it('answers malformed JSON with 400', async () => {
    const response = await request(app).post('/api/v1/x').type('json').send('{"a":').expect(400);
    expect(errorResponseSchema.parse(response.body).error.code).toBe('bad_request');
  });

  it('answers an oversized body with 413', async () => {
    const response = await request(app).post('/api/v1/x').send({ a: 'x'.repeat(200_000) }).expect(413);
    expect(errorResponseSchema.parse(response.body).error.code).toBe('payload_too_large');
  });

  const throwing = express();
  throwing.use(pinoHttp({ logger }));
  throwing.get('/crash', () => {
    throw new Error('select * from user_credentials failed');
  });
  throwing.get('/invalid', () => {
    z.object({ email: z.email() }).parse({ email: 'x' });
  });
  throwing.use(errorHandler);

  it('hides the cause of an unexpected error', async () => {
    const response = await request(throwing).get('/crash').expect(500);
    expect(response.body).toEqual({ error: { code: 'internal', message: 'Something went wrong' } });
  });

  it('names the invalid field', async () => {
    const response = await request(throwing).get('/invalid').expect(422);
    expect(errorResponseSchema.parse(response.body).error.details?.[0]?.path).toBe('email');
  });
});

describe('headers', () => {
  it('allows only listed browser origins', async () => {
    const allowed = await request(app).get('/healthz').set('Origin', 'http://allowed.test');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://allowed.test');
    const other = await request(app).get('/healthz').set('Origin', 'http://other.test');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('does not reveal the framework', async () => {
    const response = await request(app).get('/healthz');
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });
});
