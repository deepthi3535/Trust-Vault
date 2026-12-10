import type { DbClient, DbDialect } from './types.js';

interface Migration {
  version: number;
  name: string;
  up: (dialect: DbDialect) => string[];
}

const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: (dialect) => {
      const blobType = dialect === 'postgres' ? 'BYTEA' : 'BLOB';
      const seqType = dialect === 'postgres' ? 'BIGINT' : 'INTEGER';

      const statements = [
        `CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          revoked_at TEXT
        )`,
        `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
        `CREATE TABLE IF NOT EXISTS documents (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL REFERENCES users(id),
          title TEXT NOT NULL,
          original_filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE INDEX IF NOT EXISTS idx_documents_owner_id ON documents(owner_id)`,
        `CREATE TABLE IF NOT EXISTS document_blobs (
          document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
          content ${blobType} NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS document_shares (
          id TEXT PRIMARY KEY,
          document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          permission TEXT NOT NULL CHECK (permission IN ('view', 'download')),
          share_token TEXT NOT NULL UNIQUE,
          granted_by TEXT NOT NULL REFERENCES users(id),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          revoked_at TEXT
        )`,
        `CREATE INDEX IF NOT EXISTS idx_shares_doc_user ON document_shares(document_id, user_id)`,
        `CREATE INDEX IF NOT EXISTS idx_shares_user ON document_shares(user_id)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_shares_active_unique
          ON document_shares(document_id, user_id)
          WHERE revoked_at IS NULL`,
        `CREATE TABLE IF NOT EXISTS audit_logs (
          seq ${seqType} PRIMARY KEY,
          id TEXT NOT NULL UNIQUE,
          actor_id TEXT,
          actor_email TEXT NOT NULL,
          action TEXT NOT NULL,
          document_id TEXT,
          document_owner_id TEXT,
          document_title TEXT,
          target_user_id TEXT,
          target_user_email TEXT,
          details TEXT NOT NULL,
          ip_address TEXT NOT NULL,
          created_at TEXT NOT NULL,
          prev_hash TEXT NOT NULL,
          entry_hash TEXT NOT NULL
        )`,
        `CREATE INDEX IF NOT EXISTS idx_audit_doc ON audit_logs(document_id, seq)`,
        `CREATE INDEX IF NOT EXISTS idx_audit_owner ON audit_logs(document_owner_id, seq)`,
        `CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_id, seq)`,
      ];

      if (dialect === 'sqlite') {
        statements.push(
          `CREATE TRIGGER IF NOT EXISTS audit_logs_no_update
            BEFORE UPDATE ON audit_logs
            BEGIN
              SELECT RAISE(ABORT, 'audit_logs is append-only and cannot be updated');
            END`,
          `CREATE TRIGGER IF NOT EXISTS audit_logs_no_delete
            BEFORE DELETE ON audit_logs
            BEGIN
              SELECT RAISE(ABORT, 'audit_logs is append-only and cannot be deleted');
            END`
        );
      } else {
        statements.push(
          `CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
            RETURNS trigger AS $$
            BEGIN
              RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted';
            END;
            $$ LANGUAGE plpgsql`,
          `DROP TRIGGER IF EXISTS audit_logs_no_update ON audit_logs`,
          `CREATE TRIGGER audit_logs_no_update
            BEFORE UPDATE ON audit_logs
            FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation()`,
          `DROP TRIGGER IF EXISTS audit_logs_no_delete ON audit_logs`,
          `CREATE TRIGGER audit_logs_no_delete
            BEFORE DELETE ON audit_logs
            FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation()`
        );
      }

      return statements;
    },
  },
  {
    version: 2,
    name: 'add_profile_session_and_storage_metadata',
    up: () => [
      `ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'`,
      `ALTER TABLE sessions ADD COLUMN public_id TEXT`,
      `ALTER TABLE sessions ADD COLUMN ip_address TEXT`,
      `ALTER TABLE sessions ADD COLUMN user_agent TEXT`,
      `UPDATE sessions SET public_id = id WHERE public_id IS NULL`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_public_id ON sessions(public_id)`,
      `ALTER TABLE documents ADD COLUMN storage_key TEXT`,
      `UPDATE documents SET storage_key = id WHERE storage_key IS NULL`,
    ],
  },
  {
    version: 3,
    name: 'add_password_reset_tokens',
    up: () => [
      `CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_reset_tokens_user ON password_reset_tokens(user_id)`,
    ],
  },
];

export async function runMigrations(db: DbClient): Promise<void> {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    )
  `);

  const appliedRows = await db.query<{ version: number }>('SELECT version FROM schema_migrations');
  const applied = new Set(appliedRows.map((r) => Number(r.version)));

  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;

    await db.transaction(async (tx) => {
      for (const stmt of migration.up(tx.dialect)) {
        await tx.execute(stmt);
      }
      await tx.execute(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES ($1, $2, $3)',
        [migration.version, migration.name, new Date().toISOString()]
      );
    });
  }
}

// Allow running directly via `npm run migrate`
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('migrate.ts') || process.argv[1].endsWith('migrate.js'));

if (isDirectRun) {
  const { createDbClient } = await import('./index.js');
  await import('dotenv/config');
  const db = createDbClient();
  try {
    await runMigrations(db);
    console.log(`Migrations applied successfully (${db.dialect})`);
  } finally {
    await db.close();
  }
}
