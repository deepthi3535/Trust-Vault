import { createRequire } from 'node:module';
import type { DatabaseSync as DatabaseSyncType, SQLInputValue } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { DbClient, DbExecutor, DbParam, TransactionOptions } from './types.js';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');

/**
 * Rewrites PostgreSQL-style $1, $2 placeholders into SQLite ? placeholders
 * and expands the parameter array to match each occurrence in order.
 */
function bindSqliteParams(sql: string, params: DbParam[]): { text: string; values: SQLInputValue[] } {
  const values: SQLInputValue[] = [];
  let out = '';
  let i = 0;
  let inSingleQuote = false;

  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'") {
      inSingleQuote = !inSingleQuote;
      out += ch;
      i += 1;
      continue;
    }

    if (!inSingleQuote && ch === '$' && i + 1 < sql.length && /\d/.test(sql[i + 1])) {
      let j = i + 1;
      while (j < sql.length && /\d/.test(sql[j])) {
        j += 1;
      }
      const index = Number(sql.slice(i + 1, j)) - 1;
      if (index < 0 || index >= params.length) {
        throw new Error(`Missing SQL parameter $${index + 1}`);
      }
      const raw = params[index];
      if (typeof raw === 'boolean') {
        values.push(raw ? 1 : 0);
      } else if (raw instanceof Uint8Array && !Buffer.isBuffer(raw)) {
        values.push(Buffer.from(raw));
      } else {
        values.push(raw as SQLInputValue);
      }
      out += '?';
      i = j;
      continue;
    }

    out += ch;
    i += 1;
  }

  return { text: out, values };
}

class SqliteExecutor implements DbExecutor {
  readonly dialect = 'sqlite' as const;

  constructor(protected readonly db: DatabaseSyncType) {}

  async query<T = Record<string, unknown>>(sql: string, params: DbParam[] = []): Promise<T[]> {
    const { text, values } = bindSqliteParams(sql, params);
    const stmt = this.db.prepare(text);
    const rows = stmt.all(...values);
    return rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: DbParam[] = []): Promise<T | null> {
    const { text, values } = bindSqliteParams(sql, params);
    const stmt = this.db.prepare(text);
    const row = stmt.get(...values);
    return (row as T | undefined) ?? null;
  }

  async execute(sql: string, params: DbParam[] = []): Promise<{ changes: number }> {
    const { text, values } = bindSqliteParams(sql, params);
    const stmt = this.db.prepare(text);
    const res = stmt.run(...values);
    return { changes: Number(res.changes ?? 0) };
  }
}

export class SqliteDbClient extends SqliteExecutor implements DbClient {
  private txChain: Promise<void> = Promise.resolve();

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec('PRAGMA busy_timeout = 5000;');
    super(db);
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>, _options?: TransactionOptions): Promise<T> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.txChain;
    this.txChain = prev.then(() => next);
    await prev;

    try {
      this.db.exec('BEGIN IMMEDIATE;');
      const result = await fn(new SqliteExecutor(this.db));
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback error if transaction was not active
      }
      throw err;
    } finally {
      release();
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
