import crypto from 'node:crypto';
import type { DbClient, DbExecutor } from '../db/types.js';

export type AuditAction =
  | 'register'
  | 'login'
  | 'login_failed'
  | 'logout'
  | 'upload'
  | 'share'
  | 'permission_change'
  | 'revoke'
  | 'view'
  | 'download'
  | 'delete'
  | 'profile_update'
  | 'password_change'
  | 'password_reset_requested'
  | 'password_reset'
  | 'session_revoke'
  | 'access_denied';

export interface AuditInput {
  actorId: string | null;
  actorEmail: string;
  action: AuditAction;
  documentId?: string | null;
  documentOwnerId?: string | null;
  documentTitle?: string | null;
  targetUserId?: string | null;
  targetUserEmail?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export interface AuditLogRow {
  seq: number | string;
  id: string;
  actor_id: string | null;
  actor_email: string;
  action: AuditAction;
  document_id: string | null;
  document_owner_id: string | null;
  document_title: string | null;
  target_user_id: string | null;
  target_user_email: string | null;
  details: string;
  ip_address: string;
  created_at: string;
  prev_hash: string;
  entry_hash: string;
}

export interface AuditVerificationResult {
  valid: boolean;
  totalEntries: number;
  headHash: string;
  brokenAtSeq: number | null;
  reason: string | null;
}

const GENESIS_HASH = '0'.repeat(64);

export function computeAuditEntryHash(payload: {
  seq: number;
  id: string;
  actorId: string | null;
  actorEmail: string;
  action: string;
  documentId: string | null;
  documentOwnerId: string | null;
  documentTitle: string | null;
  targetUserId: string | null;
  targetUserEmail: string | null;
  details: string;
  ipAddress: string;
  createdAt: string;
  prevHash: string;
}): string {
  const canonical = JSON.stringify({
    seq: payload.seq,
    id: payload.id,
    actorId: payload.actorId,
    actorEmail: payload.actorEmail,
    action: payload.action,
    documentId: payload.documentId,
    documentOwnerId: payload.documentOwnerId,
    documentTitle: payload.documentTitle,
    targetUserId: payload.targetUserId,
    targetUserEmail: payload.targetUserEmail,
    details: payload.details,
    ipAddress: payload.ipAddress,
    createdAt: payload.createdAt,
    prevHash: payload.prevHash,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Appends a single tamper-evident entry to audit_logs.
 * MUST be executed inside `db.transaction(..., { exclusiveAudit: true })`
 * so `seq` and `prev_hash` remain contiguous and fork-free under concurrency.
 */
export async function appendAuditLog(tx: DbExecutor, input: AuditInput): Promise<AuditLogRow> {
  const last = await tx.queryOne<{ seq: number | string; entry_hash: string }>(
    'SELECT seq, entry_hash FROM audit_logs ORDER BY seq DESC LIMIT 1'
  );

  const seq = last ? Number(last.seq) + 1 : 1;
  const prevHash = last ? last.entry_hash : GENESIS_HASH;
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const details = JSON.stringify(input.details ?? {});
  const ipAddress = input.ipAddress ?? 'unknown';

  const rowPayload = {
    seq,
    id,
    actorId: input.actorId,
    actorEmail: input.actorEmail,
    action: input.action,
    documentId: input.documentId ?? null,
    documentOwnerId: input.documentOwnerId ?? null,
    documentTitle: input.documentTitle ?? null,
    targetUserId: input.targetUserId ?? null,
    targetUserEmail: input.targetUserEmail ?? null,
    details,
    ipAddress,
    createdAt,
    prevHash,
  };

  const entryHash = computeAuditEntryHash(rowPayload);

  await tx.execute(
    `INSERT INTO audit_logs (
      seq, id, actor_id, actor_email, action,
      document_id, document_owner_id, document_title,
      target_user_id, target_user_email,
      details, ip_address, created_at, prev_hash, entry_hash
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
    [
      seq,
      id,
      rowPayload.actorId,
      rowPayload.actorEmail,
      rowPayload.action,
      rowPayload.documentId,
      rowPayload.documentOwnerId,
      rowPayload.documentTitle,
      rowPayload.targetUserId,
      rowPayload.targetUserEmail,
      details,
      ipAddress,
      createdAt,
      prevHash,
      entryHash,
    ]
  );

  return {
    seq,
    id,
    actor_id: rowPayload.actorId,
    actor_email: rowPayload.actorEmail,
    action: input.action,
    document_id: rowPayload.documentId,
    document_owner_id: rowPayload.documentOwnerId,
    document_title: rowPayload.documentTitle,
    target_user_id: rowPayload.targetUserId,
    target_user_email: rowPayload.targetUserEmail,
    details,
    ip_address: ipAddress,
    created_at: createdAt,
    prev_hash: prevHash,
    entry_hash: entryHash,
  };
}

export async function recordStandaloneAudit(db: DbClient, input: AuditInput): Promise<AuditLogRow> {
  return db.transaction((tx) => appendAuditLog(tx, input), { exclusiveAudit: true });
}

export async function verifyAuditChain(db: DbClient): Promise<AuditVerificationResult> {
  const rows = await db.query<AuditLogRow>('SELECT * FROM audit_logs ORDER BY seq ASC');
  let expectedSeq = 1;
  let expectedPrevHash = GENESIS_HASH;

  for (const row of rows) {
    const seqNum = Number(row.seq);
    if (seqNum !== expectedSeq) {
      return {
        valid: false,
        totalEntries: rows.length,
        headHash: rows.length > 0 ? rows[rows.length - 1].entry_hash : GENESIS_HASH,
        brokenAtSeq: expectedSeq,
        reason: `Sequence gap or out-of-order entry: expected seq ${expectedSeq}, found ${seqNum}`,
      };
    }

    if (row.prev_hash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: rows.length,
        headHash: rows[rows.length - 1].entry_hash,
        brokenAtSeq: seqNum,
        reason: `Previous hash mismatch at seq ${seqNum}`,
      };
    }

    const recomputed = computeAuditEntryHash({
      seq: seqNum,
      id: row.id,
      actorId: row.actor_id,
      actorEmail: row.actor_email,
      action: row.action,
      documentId: row.document_id,
      documentOwnerId: row.document_owner_id,
      documentTitle: row.document_title,
      targetUserId: row.target_user_id,
      targetUserEmail: row.target_user_email,
      details: row.details,
      ipAddress: row.ip_address,
      createdAt: row.created_at,
      prevHash: row.prev_hash,
    });

    if (recomputed !== row.entry_hash) {
      return {
        valid: false,
        totalEntries: rows.length,
        headHash: rows[rows.length - 1].entry_hash,
        brokenAtSeq: seqNum,
        reason: `Entry hash mismatch at seq ${seqNum} (record contents altered)`,
      };
    }

    expectedSeq += 1;
    expectedPrevHash = row.entry_hash;
  }

  return {
    valid: true,
    totalEntries: rows.length,
    headHash: expectedPrevHash,
    brokenAtSeq: null,
    reason: null,
  };
}
