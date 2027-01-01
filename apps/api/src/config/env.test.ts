import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const valid = {
  NODE_ENV: 'test',
  PORT: '4000',
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgresql://user:hunter2@127.0.0.1:5432/iqamat_test',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  EMAIL_CODE_SECRET: 'c'.repeat(32),
  MAIL_TRANSPORT: 'file',
};

describe('parseEnv', () => {
  it('accepts a complete environment', () => {
    expect(parseEnv(valid)).toMatchObject({ PORT: 4000, CORS_ORIGINS: [] });
  });

  it.each(Object.keys(valid))('fails when %s is missing', (name) => {
    expect(() => parseEnv({ ...valid, [name]: undefined })).toThrow(name);
  });

  it('rejects a database that is not PostgreSQL', () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'mysql://localhost/x' })).toThrow('DATABASE_URL');
  });

  it('rejects a short or repeated secret', () => {
    expect(() => parseEnv({ ...valid, JWT_ACCESS_SECRET: 'short' })).toThrow('JWT_ACCESS_SECRET');
    expect(() => parseEnv({ ...valid, JWT_REFRESH_SECRET: valid.JWT_ACCESS_SECRET })).toThrow('must differ');
  });

  it('refuses to run in production without real email', () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: 'production' })).toThrow('MAIL_TRANSPORT');
  });

  it('never prints a value', () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'hunter2' })).toThrow(/^(?!.*hunter2)/);
  });

  it('splits the CORS list', () => {
    expect(parseEnv({ ...valid, CORS_ORIGINS: 'http://a.test, http://b.test,' }).CORS_ORIGINS).toEqual([
      'http://a.test',
      'http://b.test',
    ]);
  });
});
