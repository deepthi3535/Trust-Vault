import { Router } from 'express';
import type { DbClient } from '../db/types.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { recordStandaloneAudit } from '../services/audit.js';
import { resolveShareTokenAccess } from '../services/authz.js';
import { getClientIp } from '../services/security.js';
import { sendProtectedDocument } from './documents.js';

export function createSharesRouter(db: DbClient): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(db);

  router.use(requireAuth);

  router.get('/:token', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveShareTokenAccess(db, user, req.params.token);
      if (!resolved.found) {
        res.status(404).json({ error: 'Share link not found' });
        return;
      }
      if (!resolved.authorized) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'share_token_meta', reason: resolved.reason },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({
          error: resolved.reason === 'revoked' ? 'Access to this document has been revoked' : 'This share link belongs to another user',
        });
        return;
      }

      res.status(200).json({
        document: resolved.doc,
        access: resolved.access,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:token/view', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveShareTokenAccess(db, user, req.params.token);
      if (!resolved.found) {
        res.status(404).json({ error: 'Share link not found' });
        return;
      }
      if (!resolved.authorized) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'share_token_view', reason: resolved.reason },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({
          error: resolved.reason === 'revoked' ? 'Access to this document has been revoked' : 'This share link belongs to another user',
        });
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
        details: { access: resolved.access, via: 'share_token', shareId: resolved.share.id },
        ipAddress: getClientIp(req),
      });

      sendProtectedDocument(res, resolved.doc, blob.content, 'view');
    } catch (err) {
      next(err);
    }
  });

  router.get('/:token/download', async (req, res, next) => {
    try {
      const user = req.user!;
      const resolved = await resolveShareTokenAccess(db, user, req.params.token);
      if (!resolved.found) {
        res.status(404).json({ error: 'Share link not found' });
        return;
      }
      if (!resolved.authorized) {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'share_token_download', reason: resolved.reason },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({
          error: resolved.reason === 'revoked' ? 'Access to this document has been revoked' : 'This share link belongs to another user',
        });
        return;
      }

      if (resolved.access !== 'download') {
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'access_denied',
          documentId: resolved.doc.id,
          documentOwnerId: resolved.doc.owner_id,
          documentTitle: resolved.doc.title,
          details: { endpoint: 'share_token_download', reason: 'view_only_cannot_download', actualAccess: resolved.access },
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
        details: { access: resolved.access, via: 'share_token', shareId: resolved.share.id },
        ipAddress: getClientIp(req),
      });

      sendProtectedDocument(res, resolved.doc, blob.content, 'download');
    } catch (err) {
      next(err);
    }
  });

  return router;
}
