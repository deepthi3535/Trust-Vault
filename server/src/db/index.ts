import path from 'node:path';
import { PostgresDbClient } from './postgres.js';
import { SqliteDbClient } from './sqlite.js';
import type { DbClient } from './types.js';

export type { DbClient, DbDialect, DbExecutor, DbParam, TransactionOptions } from './types.js';

export function createDbClient(options?: { databaseUrl?: string; sqlitePath?: string }): DbClient {
  const databaseUrl = options?.databaseUrl ?? process.env.DATABASE_URL;
  if (databaseUrl && databaseUrl.trim().length > 0) {
    return new PostgresDbClient(databaseUrl.trim());
  }

  const sqlitePath =
    options?.sqlitePath ??
    process.env.SQLITE_PATH ??
    path.resolve(process.cwd(), 'data', 'trustvault.db');

  return new SqliteDbClient(sqlitePath);
}
