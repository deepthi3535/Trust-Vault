import type { DbClient } from '../db/types.js';
import type { AuthUser } from '../middleware/auth.js';

export type DocumentAccessLevel = 'owner' | 'admin' | 'download' | 'view' | 'none';

export interface DocumentRecord {
  id: string;
  owner_id: string;
  owner_email?: string;
  owner_name?: string;
  title: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  created_at: string;
  updated_at: string;
}

export interface ShareRecord {
  id: string;
  document_id: string;
  user_id: string;
  permission: 'view' | 'download';
  share_token: string;
  revoked_at: string | null;
}

export type DocumentAccessResolution =
  | { found: false }
  | {
      found: true;
      doc: DocumentRecord;
      access: DocumentAccessLevel;
      share: ShareRecord | null;
    };

export async function resolveDocumentAccess(
  db: DbClient,
  user: AuthUser,
  documentId: string
): Promise<DocumentAccessResolution> {
  const doc = await db.queryOne<DocumentRecord>(
    `SELECT d.id, d.owner_id, u.email AS owner_email, u.name AS owner_name,
            d.title, d.original_filename, d.mime_type, d.size_bytes, d.sha256,
            d.created_at, d.updated_at
     FROM documents d
     JOIN users u ON u.id = d.owner_id
     WHERE d.id = $1`,
    [documentId]
  );

  if (!doc) {
    return { found: false };
  }

  if (doc.owner_id === user.id) {
    return { found: true, doc, access: 'owner', share: null };
  }

  if (user.role === 'admin') {
    return { found: true, doc, access: 'admin', share: null };
  }

  const share = await db.queryOne<ShareRecord>(
    `SELECT id, document_id, user_id, permission, share_token, revoked_at
     FROM document_shares
     WHERE document_id = $1 AND user_id = $2 AND revoked_at IS NULL`,
    [documentId, user.id]
  );

  if (share) {
    return { found: true, doc, access: share.permission, share };
  }

  return { found: true, doc, access: 'none', share: null };
}

export type ShareTokenResolution =
  | { found: false }
  | {
      found: true;
      authorized: false;
      reason: 'revoked' | 'wrong_user';
      doc: DocumentRecord;
    }
  | {
      found: true;
      authorized: true;
      doc: DocumentRecord;
      access: 'view' | 'download';
      share: ShareRecord;
    };

export async function resolveShareTokenAccess(
  db: DbClient,
  user: AuthUser,
  shareToken: string
): Promise<ShareTokenResolution> {
  const row = await db.queryOne<
    ShareRecord & {
      doc_id: string;
      owner_id: string;
      title: string;
      original_filename: string;
      mime_type: string;
      size_bytes: number;
      sha256: string;
      doc_created_at: string;
      doc_updated_at: string;
    }
  >(
    `SELECT s.id, s.document_id, s.user_id, s.permission, s.share_token, s.revoked_at,
            d.id AS doc_id, d.owner_id, d.title, d.original_filename, d.mime_type,
            d.size_bytes, d.sha256, d.created_at AS doc_created_at, d.updated_at AS doc_updated_at
     FROM document_shares s
     JOIN documents d ON d.id = s.document_id
     WHERE s.share_token = $1`,
    [shareToken]
  );

  if (!row) {
    return { found: false };
  }

  const doc: DocumentRecord = {
    id: row.doc_id,
    owner_id: row.owner_id,
    title: row.title,
    original_filename: row.original_filename,
    mime_type: row.mime_type,
    size_bytes: Number(row.size_bytes),
    sha256: row.sha256,
    created_at: row.doc_created_at,
    updated_at: row.doc_updated_at,
  };

  if (row.user_id !== user.id) {
    return { found: true, authorized: false, reason: 'wrong_user', doc };
  }

  if (row.revoked_at !== null) {
    return { found: true, authorized: false, reason: 'revoked', doc };
  }

  return {
    found: true,
    authorized: true,
    doc,
    access: row.permission,
    share: {
      id: row.id,
      document_id: row.document_id,
      user_id: row.user_id,
      permission: row.permission,
      share_token: row.share_token,
      revoked_at: row.revoked_at,
    },
  };
}

export function canView(access: DocumentAccessLevel): boolean {
  return access === 'owner' || access === 'admin' || access === 'download' || access === 'view';
}

export function canDownload(access: DocumentAccessLevel): boolean {
  return access === 'owner' || access === 'admin' || access === 'download';
}

export function canManage(access: DocumentAccessLevel): boolean {
  return access === 'owner' || access === 'admin';
}
