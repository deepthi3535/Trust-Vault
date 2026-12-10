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
      const searchFilter = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const page = Math.max(Number(req.query.page ?? 1) || 1, 1);
      const pageSize = Math.min(Math.max(Number(req.query.pageSize ?? req.query.limit ?? 50) || 50, 1), 200);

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

      if (searchFilter) {
        params.push(`%${searchFilter}%`);
        const sIdx = params.length;
        conditions.push(
          `(LOWER(actor_email) LIKE $${sIdx} OR LOWER(COALESCE(document_title, '')) LIKE $${sIdx} OR LOWER(COALESCE(target_user_email, '')) LIKE $${sIdx} OR LOWER(COALESCE(document_id, '')) LIKE $${sIdx})`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countRow = await db.queryOne<{ count: number | string }>(
        `SELECT COUNT(*) AS count FROM audit_logs ${whereClause}`,
        params
      );
      const total = Number(countRow?.count ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const offset = (page - 1) * pageSize;

      const pagedParams = [...params, pageSize, offset];
      const limitParam = `$${pagedParams.length - 1}`;
      const offsetParam = `$${pagedParams.length}`;

      const entries = await db.query<AuditLogRow>(
        `SELECT * FROM audit_logs ${whereClause} ORDER BY seq DESC LIMIT ${limitParam} OFFSET ${offsetParam}`,
        pagedParams
      );

      const scopeConditions: string[] = [];
      const scopeParams: Array<string | number> = [];
      if (user.role !== 'admin') {
        scopeParams.push(user.id);
        scopeConditions.push(`(document_owner_id = $1 OR (document_id IS NULL AND actor_id = $1))`);
      }
      const scopeWhere = scopeConditions.length > 0 ? `WHERE ${scopeConditions.join(' AND ')}` : '';
      const actionCounts = await db.query<{ action: string; count: number | string }>(
        `SELECT action, COUNT(*) AS count FROM audit_logs ${scopeWhere} GROUP BY action`,
        scopeParams
      );
      const countMap = new Map(actionCounts.map((r) => [r.action, Number(r.count)]));
      const totalScopedEvents = actionCounts.reduce((acc, r) => acc + Number(r.count), 0);

      res.status(200).json({
        entries: entries.map((e) => ({
          ...e,
          seq: Number(e.seq),
        })),
        total,
        page,
        pageSize,
        totalPages,
        stats: {
          totalEvents: totalScopedEvents,
          logins: countMap.get('login') ?? 0,
          uploads: countMap.get('upload') ?? 0,
          shares: (countMap.get('share') ?? 0) + (countMap.get('permission_change') ?? 0),
          revocations: countMap.get('revoke') ?? 0,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Verify the entire hash chain integrity
  router.get('/verify', async (_req, res, next) => {
    try {
      const result = await verifyAuditChain(db);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  // Explicitly refuse any attempt to create, edit, or delete audit entries
  router.all('/', (_req, res) => {
    res.status(405).json({ error: 'Audit trail is strictly append-only; modifications are forbidden' });
  });
  router.all('/:entryId', (_req, res) => {
    res.status(405).json({ error: 'Audit trail is strictly append-only; modifications are forbidden' });
  });

  return router;
}
