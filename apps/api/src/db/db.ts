import type { QueryResult, QueryResultRow } from 'pg';

/** What a repository needs: the pool, or one client inside a transaction. */
export interface Db {
  query<Row extends QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<Row>>;
}
