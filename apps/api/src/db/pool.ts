import pg from 'pg';

// A calendar day stays 'YYYY-MM-DD'. The default parser turns it into a local Date and can shift the day.
const DATE_OID = 1082;
// An instant becomes the ISO text the API sends.
const TIMESTAMPTZ_OID = 1184;
const types = new pg.TypeOverrides();
types.setTypeParser(DATE_OID, (value: string) => value);
types.setTypeParser(TIMESTAMPTZ_OID, (value: string) => new Date(value).toISOString());

export type Pool = pg.Pool;
export type PoolClient = pg.PoolClient;

export function createPool(connectionString: string): Pool {
  return new pg.Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 15_000,
    options: '-c timezone=UTC',
    types,
  });
}
