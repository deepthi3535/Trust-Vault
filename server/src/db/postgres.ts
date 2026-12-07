import pg from 'pg';
import type { DbClient, DbExecutor, DbParam, TransactionOptions } from './types.js';

const { Pool } = pg;

class PgExecutor implements DbExecutor {
  readonly dialect = 'postgres' as const;

  constructor(protected readonly client: pg.Pool | pg.PoolClient) {}

  async query<T = Record<string, unknown>>(sql: string, params: DbParam[] = []): Promise<T[]> {
    const res = await this.client.query(sql, params);
    return res.rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: DbParam[] = []): Promise<T | null> {
    const res = await this.client.query(sql, params);
    return (res.rows[0] as T | undefined) ?? null;
  }

  async execute(sql: string, params: DbParam[] = []): Promise<{ changes: number }> {
    const res = await this.client.query(sql, params);
    return { changes: res.rowCount ?? 0 };
  }
}

export class PostgresDbClient extends PgExecutor implements DbClient {
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    const useSsl =
      process.env.DATABASE_SSL === 'true' ||
      (process.env.NODE_ENV === 'production' && !connectionString.includes('localhost') && !connectionString.includes('127.0.0.1'));

    const pool = new Pool({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
    });
    super(pool);
    this.pool = pool;
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>, options?: TransactionOptions): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (options?.exclusiveAudit) {
        await client.query('LOCK TABLE audit_logs IN EXCLUSIVE MODE');
      }
      const result = await fn(new PgExecutor(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
