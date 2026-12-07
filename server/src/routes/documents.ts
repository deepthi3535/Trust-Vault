import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import multer from 'multer';
import type { DbClient } from '../db/types.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { appendAuditLog, recordStandaloneAudit } from '../services/audit.js';
import {
  canDownload,
  canManage,
  canView,
  resolveDocumentAccess,
  type DocumentRecord,
} from '../services/authz.js';
import { validateUploadedFile } from '../services/fileValidation.js';
import { generateOpaqueToken, getClientIp } from '../services/security.js';

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

const ACTIVE_SCRIPT_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/ecmascript',
  'text/xml',
  'application/xml',
]);

export function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[\r\n\0"\\\/]/g, '_').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 180) : 'document';
}

export function buildContentDisposition(disposition: 'inline' | 'attachment', filename: string): string {
  const asciiFallback = sanitizeFilename(filename).replace(/[^\x20-\x7E]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export function sendProtectedDocument(
  res: Response,
  doc: DocumentRecord,
  content: Uint8Array | Buffer,
  mode: 'view' | 'download'
): void {
  const buffer = Buffer.isBuffer(content) ? content : Buffer.from(content);

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (mode === 'view') {
    const normalizedMime = doc.mime_type.split(';')[0].trim().toLowerCase();
    const safeMime = ACTIVE_SCRIPT_MIME_TYPES.has(normalizedMime)
      ? 'text/plain; charset=utf-8'
      : doc.mime_type || 'application/octet-stream';
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Type', safeMime);
    res.setHeader('Content-Disposition', buildContentDisposition('inline', doc.original_filename));
  } else {
    res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', buildContentDisposition('attachment', doc.original_filename));
  }

  res.setHeader('Content-Length', String(buffer.length));
  res.status(200).send(buffer);
}

export function createDocumentsRouter(db: DbClient): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(db);

  router.use(requireAuth);

  // List owned and shared documents for current user (with optional search/filter/sort)
  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : 'all';
      const sharingFilter = typeof req.query.sharing === 'string' ? req.query.sharing.trim().toLowerCase() : 'all';
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'date_desc';

      const ownedRaw = await db.query<
        DocumentRecord & { active_share_count: number | string; storage_key?: string | null }
      >(
        `SELECT d.id, d.owner_id, d.title, d.original_filename, d.mime_type,
                d.size_bytes, d.sha256, d.storage_key, d.created_at, d.updated_at,
                (SELECT COUNT(*) FROM document_shares s WHERE s.document_id = d.id AND s.revoked_at IS NULL) AS active_share_count
         FROM documents d
         WHERE d.owner_id = $1
         ORDER BY d.created_at DESC`,
        [user.id]
      );

      const sharedRaw = await db.query<
        DocumentRecord & {
          permission: 'view' | 'download';
          share_id: string;
          share_token: string;
          shared_at: string;
        }
      >(
        `SELECT d.id, d.owner_id, u.email AS owner_email, u.name AS owner_name,
                d.title, d.original_filename, d.mime_type, d.size_bytes, d.sha256,
                d.created_at, d.updated_at,
                s.permission, s.id AS share_id, s.share_token, s.created_at AS shared_at
         FROM document_shares s
         JOIN documents d ON d.id = s.document_id
         JOIN users u ON u.id = d.owner_id
         WHERE s.user_id = $1 AND s.revoked_at IS NULL
         ORDER BY s.created_at DESC`,
        [user.id]
      );

      const matchesType = (mime: string): boolean => {
        if (!typeFilter || typeFilter === 'all') return true;
        const m = mime.toLowerCase();
        if (typeFilter === 'pdf') return m === 'application/pdf';
        if (typeFilter === 'image') return m.startsWith('image/');
        if (typeFilter === 'text') return m.startsWith('text/') || m === 'application/json';
        if (typeFilter === 'office') {
          return m.includes('wordprocessingml') || m.includes('spreadsheetml') || m.includes('presentationml') || m === 'application/msword' || m === 'application/vnd.ms-excel' || m === 'application/vnd.ms-powerpoint';
        }
        return true;
      };

      const matchesSearch = (title: string, filename: string, extra?: string): boolean => {
        if (!search) return true;
        return (
          title.toLowerCase().includes(search) ||
          filename.toLowerCase().includes(search) ||
          (extra ? extra.toLowerCase().includes(search) : false)
        );
      };

      const comparator = <T extends { title: string; created_at: string; size_bytes: number }>(a: T, b: T): number => {
        if (sort === 'date_asc') return a.created_at.localeCompare(b.created_at);
        if (sort === 'name_asc') return a.title.localeCompare(b.title);
        if (sort === 'size_desc') return Number(b.size_bytes) - Number(a.size_bytes);
        return b.created_at.localeCompare(a.created_at);
      };

      const owned = ownedRaw
        .map((d) => ({
          ...d,
          size_bytes: Number(d.size_bytes),
          active_share_count: Number(d.active_share_count),
        }))
        .filter((d) => {
          if (!matchesSearch(d.title, d.original_filename)) return false;
          if (!matchesType(d.mime_type)) return false;
          if (sharingFilter === 'private' && d.active_share_count > 0) return false;
          if (sharingFilter === 'shared' && d.active_share_count === 0) return false;
          return true;
        })
        .sort(comparator);

      const shared = sharedRaw
        .map((d) => ({
          ...d,
          size_bytes: Number(d.size_bytes),
        }))
        .filter((d) => {
          if (!matchesSearch(d.title, d.original_filename, d.owner_email)) return false;
          if (!matchesType(d.mime_type)) return false;
          return true;
        })
        .sort(comparator);

      res.status(200).json({ owned, shared });
    } catch (err) {
      next(err);
    }
  });

  // Upload a new document (private by default, validated server-side)
  router.post('/', upload.single('file'), async (req, res, next) => {
    try {
      const user = req.user!;
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'File is required (multipart field "file")' });
        return;
      }

      const docId = crypto.randomUUID();
      const validation = validateUploadedFile(docId, file.originalname || 'document', file.mimetype, file.buffer);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const { safeOriginalName, validatedMimeType, storageKey } = validation.value;
      const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const title = rawTitle.length > 0 ? rawTitle.slice(0, 200) : safeOriginalName;
      const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const nowIso = new Date().toISOString();
      const ipAddress = getClientIp(req);

      await db.transaction(
        async (tx) => {
          await tx.execute(
            `INSERT INTO documents (
              id, owner_id, title, original_filename, mime_type, size_bytes, sha256, storage_key, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              docId,
              user.id,
              title,
              safeOriginalName,
              validatedMimeType,
              file.buffer.length,
              sha256,
              storageKey,
              nowIso,
              nowIso,
            ]
          );
          await tx.execute(
            'INSERT INTO document_blobs (document_id, content) VALUES ($1, $2)',
            [docId, file.buffer]
          );
          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'upload',
            documentId: docId,
            documentOwnerId: user.id,
            documentTitle: title,
            details: {
              originalFilename: safeOriginalName,
              mimeType: validatedMimeType,
              sizeBytes: file.buffer.length,
              sha256,
              storageKey,
            },
            ipAddress,
          });
        },
        { exclusiveAudit: true }
      );

      res.status(201).json({
        document: {
          id: docId,
          owner_id: user.id,
          title,
          original_filename: safeOriginalName,
          mime_type: validatedMimeType,
          size_bytes: file.buffer.length,
          sha256,
          storage_key: storageKey,
          created_at: nowIso,
          updated_at: nowIso,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Get document metadata (requires view/download/owner/admin)
  router.get('/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveDocumentAccess(db, user, req.params.id);
      if (!resolved.found) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (!canView(resolved.access)) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'metadata', reason: 'not_shared' },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({ error: 'You do not have access to this document' });
        return;
      }

      let shares: Array<{
        id: string;
        user_id: string;
        email: string;
        name: string;
        permission: 'view' | 'download';
        share_token: string;
        created_at: string;
      }> = [];

      if (canManage(resolved.access)) {
        shares = await db.query(
          `SELECT s.id, s.user_id, u.email, u.name, s.permission, s.share_token, s.created_at
           FROM document_shares s
           JOIN users u ON u.id = s.user_id
           WHERE s.document_id = $1 AND s.revoked_at IS NULL
           ORDER BY s.created_at DESC`,
          [resolved.doc.id]
        );
      }

      res.status(200).json({
        document: {
          ...resolved.doc,
          size_bytes: Number(resolved.doc.size_bytes),
        },
        access: resolved.access,
        shares,
      });
    } catch (err) {
      next(err);
    }
  });

  // Inline view content (requires view, download, owner, or admin)
  router.get('/:id/view', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveDocumentAccess(db, user, req.params.id);
      if (!resolved.found) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (!canView(resolved.access)) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'view', reason: 'not_shared' },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({ error: 'You do not have permission to view this document' });
        return;
      }

      const blob = await db.queryOne<{ content: Uint8Array | Buffer }>(
        'SELECT content FROM document_blobs WHERE document_id = $1',
        [resolved.doc.id]
      );
      if (!blob) {
        res.status(404).json({ error: 'Document content not found' });
        return;
      }

      await recordStandaloneAudit(db, {
        actorId: user.id,
        actorEmail: user.email,
        action: 'view',
        documentId: resolved.doc.id,
        documentOwnerId: resolved.doc.owner_id,
        documentTitle: resolved.doc.title,
        details: { access: resolved.access, via: 'document_id' },
        ipAddress: getClientIp(req),
      });

      sendProtectedDocument(res, resolved.doc, blob.content, 'view');
    } catch (err) {
      next(err);
    }
  });

  // Download file (requires download, owner, or admin — strictly refused for view-only)
  router.get('/:id/download', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveDocumentAccess(db, user, req.params.id);
      if (!resolved.found) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (!canDownload(resolved.access)) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: {
            endpoint: 'download',
            reason: resolved.access === 'view' ? 'view_only_cannot_download' : 'not_shared',
            actualAccess: resolved.access,
          },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({ error: 'Download permission is required for this document' });
        return;
      }

      const blob = await db.queryOne<{ content: Uint8Array | Buffer }>(
        'SELECT content FROM document_blobs WHERE document_id = $1',
        [resolved.doc.id]
      );
      if (!blob) {
        res.status(404).json({ error: 'Document content not found' });
        return;
      }

      await recordStandaloneAudit(db, {
        actorId: user.id,
        actorEmail: user.email,
        action: 'download',
        documentId: resolved.doc.id,
        documentOwnerId: resolved.doc.owner_id,
        documentTitle: resolved.doc.title,
        details: { access: resolved.access, via: 'document_id' },
        ipAddress: getClientIp(req),
      });

      sendProtectedDocument(res, resolved.doc, blob.content, 'download');
    } catch (err) {
      next(err);
    }
  });

  // List shares for a document (owner or admin only)
  router.get('/:id/shares', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveDocumentAccess(db, user, req.params.id);
      if (!resolved.found) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (!canManage(resolved.access)) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'list_shares', reason: 'owner_required', actualAccess: resolved.access },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({ error: 'Only the document owner or an admin can inspect shares' });
        return;
      }

      const shares = await db.query(
        `SELECT s.id, s.user_id, u.email, u.name, s.permission, s.share_token, s.created_at, s.revoked_at
         FROM document_shares s
         JOIN users u ON u.id = s.user_id
         WHERE s.document_id = $1 AND s.revoked_at IS NULL
         ORDER BY s.created_at DESC`,
        [resolved.doc.id]
      );

      res.status(200).json({ shares });
    } catch (err) {
      next(err);
    }
  });

  // Grant or update share for a user by email (owner or admin only)
  router.post('/:id/shares', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveDocumentAccess(db, user, req.params.id);
      if (!resolved.found) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (!canManage(resolved.access)) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'grant_share', reason: 'owner_required', actualAccess: resolved.access },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({ error: 'Only the document owner or an admin can share this document' });
        return;
      }

      const targetEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const permission = req.body?.permission;
      if (!targetEmail) {
        res.status(400).json({ error: 'Recipient email is required' });
        return;
      }
      if (permission !== 'view' && permission !== 'download') {
        res.status(400).json({ error: 'Permission must be "view" or "download"' });
        return;
      }

      const targetUser = await db.queryOne<{ id: string; email: string; name: string }>(
        'SELECT id, email, name FROM users WHERE email = $1',
        [targetEmail]
      );
      if (!targetUser) {
        res.status(404).json({ error: 'Recipient user not found' });
        return;
      }
      if (targetUser.id === resolved.doc.owner_id) {
        res.status(400).json({ error: 'Cannot share with the document owner' });
        return;
      }

      const shareId = crypto.randomUUID();
      const shareToken = generateOpaqueToken(24);
      const nowIso = new Date().toISOString();
      const ipAddress = getClientIp(req);

      await db.transaction(
        async (tx) => {
          await tx.execute(
            `UPDATE document_shares
             SET revoked_at = $1, updated_at = $1
             WHERE document_id = $2 AND user_id = $3 AND revoked_at IS NULL`,
            [nowIso, resolved.doc.id, targetUser.id]
          );

          await tx.execute(
            `INSERT INTO document_shares (
              id, document_id, user_id, permission, share_token, granted_by, created_at, updated_at, revoked_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL)`,
            [shareId, resolved.doc.id, targetUser.id, permission, shareToken, user.id, nowIso, nowIso]
          );

          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'share',
            documentId: resolved.doc.id,
            documentOwnerId: resolved.doc.owner_id,
            documentTitle: resolved.doc.title,
            targetUserId: targetUser.id,
            targetUserEmail: targetUser.email,
            details: { permission, shareId },
            ipAddress,
          });
        },
        { exclusiveAudit: true }
      );

      res.status(201).json({
        share: {
          id: shareId,
          document_id: resolved.doc.id,
          user_id: targetUser.id,
          email: targetUser.email,
          name: targetUser.name,
          permission,
          share_token: shareToken,
          created_at: nowIso,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Update share permission (owner or admin only) — rotates share_token and logs permission_change
  router.patch('/:id/shares/:target', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveDocumentAccess(db, user, req.params.id);
      if (!resolved.found) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (!canManage(resolved.access)) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'update_share', reason: 'owner_required', actualAccess: resolved.access },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({ error: 'Only the document owner or an admin can modify sharing permissions' });
        return;
      }

      const permission = req.body?.permission;
      if (permission !== 'view' && permission !== 'download') {
        res.status(400).json({ error: 'Permission must be "view" or "download"' });
        return;
      }

      const target = req.params.target;
      const nowIso = new Date().toISOString();
      const newToken = generateOpaqueToken(24);
      const ipAddress = getClientIp(req);

      const updated = await db.transaction(
        async (tx) => {
          const active = await tx.queryOne<{
            id: string;
            user_id: string;
            permission: 'view' | 'download';
            share_token: string;
            target_email: string;
            target_name: string;
          }>(
            `SELECT s.id, s.user_id, s.permission, s.share_token, u.email AS target_email, u.name AS target_name
             FROM document_shares s
             JOIN users u ON u.id = s.user_id
             WHERE s.document_id = $1 AND s.revoked_at IS NULL AND (s.user_id = $2 OR s.id = $2)`,
            [resolved.doc.id, target]
          );

          if (!active) return null;

          if (active.permission === permission) {
            return { ...active, changed: false };
          }

          const newShareId = crypto.randomUUID();
          await tx.execute(
            'UPDATE document_shares SET revoked_at = $1, updated_at = $1 WHERE id = $2',
            [nowIso, active.id]
          );
          await tx.execute(
            `INSERT INTO document_shares (
              id, document_id, user_id, permission, share_token, granted_by, created_at, updated_at, revoked_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL)`,
            [newShareId, resolved.doc.id, active.user_id, permission, newToken, user.id, nowIso, nowIso]
          );

          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'permission_change',
            documentId: resolved.doc.id,
            documentOwnerId: resolved.doc.owner_id,
            documentTitle: resolved.doc.title,
            targetUserId: active.user_id,
            targetUserEmail: active.target_email,
            details: { previousShareId: active.id, shareId: newShareId, from: active.permission, to: permission },
            ipAddress,
          });

          return { ...active, id: newShareId, permission, share_token: newToken, changed: true };
        },
        { exclusiveAudit: true }
      );

      if (!updated) {
        res.status(404).json({ error: 'Active share not found' });
        return;
      }

      res.status(200).json({
        share: {
          id: updated.id,
          document_id: resolved.doc.id,
          user_id: updated.user_id,
          email: updated.target_email,
          name: updated.target_name,
          permission: updated.permission,
          share_token: updated.share_token,
          updated_at: nowIso,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Revoke access for a userId or shareId (owner or admin only)
  router.delete('/:id/shares/:target', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveDocumentAccess(db, user, req.params.id);
      if (!resolved.found) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (!canManage(resolved.access)) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'revoke_share', reason: 'owner_required', actualAccess: resolved.access },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({ error: 'Only the document owner or an admin can revoke access' });
        return;
      }

      const target = req.params.target;
      const nowIso = new Date().toISOString();
      const ipAddress = getClientIp(req);

      const revokedShare = await db.transaction(
        async (tx) => {
          const active = await tx.queryOne<{
            id: string;
            user_id: string;
            permission: string;
            target_email: string;
          }>(
            `SELECT s.id, s.user_id, s.permission, u.email AS target_email
             FROM document_shares s
             JOIN users u ON u.id = s.user_id
             WHERE s.document_id = $1 AND s.revoked_at IS NULL AND (s.user_id = $2 OR s.id = $2)`,
            [resolved.doc.id, target]
          );

          if (!active) {
            return null;
          }

          await tx.execute(
            'UPDATE document_shares SET revoked_at = $1, updated_at = $1 WHERE id = $2',
            [nowIso, active.id]
          );

          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'revoke',
            documentId: resolved.doc.id,
            documentOwnerId: resolved.doc.owner_id,
            documentTitle: resolved.doc.title,
            targetUserId: active.user_id,
            targetUserEmail: active.target_email,
            details: { shareId: active.id, previousPermission: active.permission },
            ipAddress,
          });

          return active;
        },
        { exclusiveAudit: true }
      );

      if (!revokedShare) {
        res.status(404).json({ error: 'Active share not found' });
        return;
      }

      res.status(200).json({
        revoked: true,
        shareId: revokedShare.id,
        userId: revokedShare.user_id,
      });
    } catch (err) {
      next(err);
    }
  });

  // Delete a document (owner or admin only)
  router.delete('/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveDocumentAccess(db, user, req.params.id);
      if (!resolved.found) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (!canManage(resolved.access)) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'delete_document', reason: 'owner_required', actualAccess: resolved.access },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({ error: 'Only the document owner or an admin can delete this document' });
        return;
      }

      const ipAddress = getClientIp(req);
      await db.transaction(
        async (tx) => {
          await tx.execute('DELETE FROM documents WHERE id = $1', [resolved.doc.id]);
          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'delete',
            documentId: resolved.doc.id,
            documentOwnerId: resolved.doc.owner_id,
            documentTitle: resolved.doc.title,
            details: { originalFilename: resolved.doc.original_filename },
            ipAddress,
          });
        },
        { exclusiveAudit: true }
      );

      res.status(200).json({ deleted: true, id: resolved.doc.id });
    } catch (err) {
      next(err);
    }
  });

  // Document-specific audit trail (owner or admin only)
  router.get('/:id/audit', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveDocumentAccess(db, user, req.params.id);
      if (!resolved.found) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (!canManage(resolved.access)) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'document_audit', reason: 'owner_required', actualAccess: resolved.access },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({ error: 'Only the document owner or an admin can view its audit trail' });
        return;
      }

      const entries = await db.query(
        'SELECT * FROM audit_logs WHERE document_id = $1 ORDER BY seq DESC',
        [resolved.doc.id]
      );

      res.status(200).json({ entries });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
