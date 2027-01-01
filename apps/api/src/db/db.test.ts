import { afterAll, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../test/testEnv';
import { createPool } from './pool';
import { withTx } from './tx';

const pool = createPool(testDatabaseUrl('TEST_DATABASE_URL'));
afterAll(() => pool.end());

const countAreas = async (name: string) => {
  const result = await pool.query<{ n: string }>('select count(*) as n from dars_areas where name = $1', [name]);
  return result.rows[0]?.n;
};

describe('pool', () => {
  it('connects as the restricted API account, in UTC', async () => {
    const result = await pool.query("select current_user as name, current_setting('timezone') as zone");
    expect(result.rows[0]).toEqual({ name: 'iqamat_api', zone: 'UTC' });
  });

  it('keeps days and large ids as strings', async () => {
    const result = await pool.query("select date '2026-03-01' as day, 9007199254740993::bigint as id");
    expect(result.rows[0]).toEqual({ day: '2026-03-01', id: '9007199254740993' });
  });

  it('returns instants as ISO text in UTC', async () => {
    const result = await pool.query("select timestamptz '2026-03-01 10:00:00.5+05' as at");
    expect(result.rows[0]).toEqual({ at: '2026-03-01T05:00:00.500Z' });
  });
});

describe('withTx', () => {
  it('saves nothing when a later step fails', async () => {
    const attempt = withTx(pool, async (client) => {
      await client.query("insert into dars_areas (name) values ('Rolled back')");
      throw new Error('later step');
    });
    await expect(attempt).rejects.toThrow('later step');
    expect(await countAreas('Rolled back')).toBe('0');
  });

  it('saves when everything succeeds', async () => {
    await withTx(pool, (client) => client.query("insert into dars_areas (name) values ('Committed')"));
    expect(await countAreas('Committed')).toBe('1');
    await pool.query("delete from dars_areas where name = 'Committed'");
  });
});
