import { Router } from 'express';
import type { DbClient } from '../db/types.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { verifyAuditChain, type AuditLogRow } from '../services/audit.js';

export function createAuditRouter(db: DbClient): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(db);

  router.use(requireAuth);

  // Owners see audit logs for their documents (+ their own account auth events); admins see all
  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
      const documentIdFilter = typeof req.query.documentId === 'string' ? req.query.documentId.trim() : '';
      const limit = Math.min(Math.max(Number(req.query.limit ?? 100) || 100, 1), 500);

      const conditions: string[] = [];
      const params: Array<string | number> = [];

      if (user.role !== 'admin') {
        params.push(user.id);
        const idx = params.length;
        conditions.push(`(document_owner_id = $${idx} OR (document_id IS NULL AND actor_id = $${idx}))`);
      }

      if (actionFilter) {
        params.push(actionFilter);
        conditions.push(`action = $${params.length}`);
      }

      if (documentIdFilter) {
        params.push(documentIdFilter);
        conditions.push(`document_id = $${params.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      params.push(limit);
      const limitParam = `$${params.length}`;

      const entries = await db.query<AuditLogRow>(
        `SELECT * FROM audit_logs ${whereClause} ORDER BY seq DESC LIMIT ${limitParam}`,
        params
      );

      res.status(200).json({
        entries: entries.map((e) => ({
          ...e,
          seq: Number(e.seq),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // Verify the entire hash chain integrity (available to authenticated users; returns aggregate integrity status without leaking other users' records)
  router.get('/verify', async (_req, res, next) => {
    try {
      const result = await verifyAuditChain(db);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  // Explicitly refuse any attempt to edit or delete audit entries
  router.all('/', (_req, res) => {
    res.status(405).json({ error: 'Audit trail is strictly append-only; modifications are forbidden' });
  });
  router.all('/:entryId', (_req, res) => {
    res.status(405).json({ error: 'Audit trail is strictly append-only; modifications are forbidden' });
  });

  return router;
}
