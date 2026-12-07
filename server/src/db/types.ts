export type DbDialect = 'sqlite' | 'postgres';

export type DbParam = string | number | boolean | Buffer | Uint8Array | null;

export interface DbExecutor {
  readonly dialect: DbDialect;
  query<T = Record<string, unknown>>(sql: string, params?: DbParam[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: DbParam[]): Promise<T | null>;
  execute(sql: string, params?: DbParam[]): Promise<{ changes: number }>;
}

export interface TransactionOptions {
  /** Serializes audit log appends so sequence numbers and hash chains stay gapless. */
  exclusiveAudit?: boolean;
}

export interface DbClient extends DbExecutor {
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>, options?: TransactionOptions): Promise<T>;
  close(): Promise<void>;
}
