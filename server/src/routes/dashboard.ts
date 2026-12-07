import { Router } from 'express';
import type { DbClient } from '../db/types.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { verifyAuditChain, type AuditLogRow } from '../services/audit.js';

export function createDashboardRouter(db: DbClient): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(db);

  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;

      const [
        ownedCountRow,
        sharedWithMeCountRow,
        activeSharesGrantedRow,
        recentOwned,
        recentShared,
        recentActivity,
        auditStatus,
      ] = await Promise.all([
        db.queryOne<{ count: number | string }>(
          'SELECT COUNT(*) AS count FROM documents WHERE owner_id = $1',
          [user.id]
        ),
        db.queryOne<{ count: number | string }>(
          'SELECT COUNT(*) AS count FROM document_shares WHERE user_id = $1 AND revoked_at IS NULL',
          [user.id]
        ),
        db.queryOne<{ count: number | string }>(
          `SELECT COUNT(*) AS count
           FROM document_shares s
           JOIN documents d ON d.id = s.document_id
           WHERE d.owner_id = $1 AND s.revoked_at IS NULL`,
          [user.id]
        ),
        db.query<{
          id: string;
          title: string;
          original_filename: string;
          mime_type: string;
          size_bytes: number;
          created_at: string;
        }>(
          `SELECT id, title, original_filename, mime_type, size_bytes, created_at
           FROM documents
           WHERE owner_id = $1
           ORDER BY created_at DESC
           LIMIT 5`,
          [user.id]
        ),
        db.query<{
          id: string;
          title: string;
          original_filename: string;
          mime_type: string;
          size_bytes: number;
          permission: 'view' | 'download';
          owner_email: string;
          shared_at: string;
        }>(
          `SELECT d.id, d.title, d.original_filename, d.mime_type, d.size_bytes,
                  s.permission, u.email AS owner_email, s.created_at AS shared_at
           FROM document_shares s
           JOIN documents d ON d.id = s.document_id
           JOIN users u ON u.id = d.owner_id
           WHERE s.user_id = $1 AND s.revoked_at IS NULL
           ORDER BY s.created_at DESC
           LIMIT 5`,
          [user.id]
        ),
        db.query<AuditLogRow>(
          user.role === 'admin'
            ? 'SELECT * FROM audit_logs ORDER BY seq DESC LIMIT 8'
            : `SELECT * FROM audit_logs
               WHERE document_owner_id = $1 OR (document_id IS NULL AND actor_id = $1)
               ORDER BY seq DESC
               LIMIT 8`,
          user.role === 'admin' ? [] : [user.id]
        ),
        verifyAuditChain(db),
      ]);

      const ownedDocuments = Number(ownedCountRow?.count ?? 0);
      const sharedWithMeDocuments = Number(sharedWithMeCountRow?.count ?? 0);

      res.status(200).json({
        stats: {
          totalDocuments: ownedDocuments + sharedWithMeDocuments,
          ownedDocuments,
          sharedWithMeDocuments,
          activeSharesGranted: Number(activeSharesGrantedRow?.count ?? 0),
        },
        recentDocuments: [
          ...recentOwned.map((d) => ({
            id: d.id,
            title: d.title,
            original_filename: d.original_filename,
            mime_type: d.mime_type,
            size_bytes: Number(d.size_bytes),
            access: 'owner' as const,
            timestamp: d.created_at,
          })),
          ...recentShared.map((d) => ({
            id: d.id,
            title: d.title,
            original_filename: d.original_filename,
            mime_type: d.mime_type,
            size_bytes: Number(d.size_bytes),
            access: d.permission,
            owner_email: d.owner_email,
            timestamp: d.shared_at,
          })),
        ]
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
          .slice(0, 6),
        recentActivity: recentActivity.map((e) => ({
          ...e,
          seq: Number(e.seq),
        })),
        auditStatus,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
