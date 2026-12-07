import { Router } from 'express';
import type { DbClient } from '../db/types.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { appendAuditLog, type AuditLogRow } from '../services/audit.js';
import { getClientIp, hashPassword, verifyPassword } from '../services/security.js';

export function createProfileRouter(db: DbClient, options?: { disableRateLimit?: boolean }): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(db);

  const passwordLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 15,
    keyPrefix: 'password-change',
    message: 'Too many password change attempts. Please try again later.',
    disabled: options?.disableRateLimit,
  });

  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;

      const [ownedRow, sharedWithMeRow, sharedByMeRow, recentActivity] = await Promise.all([
        db.queryOne<{ count: number | string }>(
          'SELECT COUNT(*) AS count FROM documents WHERE owner_id = $1',
          [user.id]
        ),
        db.queryOne<{ count: number | string }>(
          'SELECT COUNT(*) AS count FROM document_shares WHERE user_id = $1 AND revoked_at IS NULL',
          [user.id]
        ),
        db.queryOne<{ count: number | string }>(
          `SELECT COUNT(DISTINCT s.document_id) AS count
           FROM document_shares s
           JOIN documents d ON d.id = s.document_id
           WHERE d.owner_id = $1 AND s.revoked_at IS NULL`,
          [user.id]
        ),
        db.query<AuditLogRow>(
          `SELECT * FROM audit_logs
           WHERE actor_id = $1 OR document_owner_id = $1
           ORDER BY seq DESC
           LIMIT 10`,
          [user.id]
        ),
      ]);

      res.status(200).json({
        user,
        stats: {
          ownedDocuments: Number(ownedRow?.count ?? 0),
          sharedWithMeDocuments: Number(sharedWithMeRow?.count ?? 0),
          sharedByMeDocuments: Number(sharedByMeRow?.count ?? 0),
        },
        recentActivity: recentActivity.map((e) => ({
          ...e,
          seq: Number(e.seq),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/', async (req, res, next) => {
    try {
      const user = req.user!;

      // Explicit protection against mass assignment / role escalation
      if (
        req.body &&
        (Object.prototype.hasOwnProperty.call(req.body, 'role') ||
          Object.prototype.hasOwnProperty.call(req.body, 'status') ||
          Object.prototype.hasOwnProperty.call(req.body, 'id') ||
          Object.prototype.hasOwnProperty.call(req.body, 'email'))
      ) {
        res.status(403).json({ error: 'Modifying role, status, email, or account ID is forbidden' });
        return;
      }

      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      if (rawName.length < 1 || rawName.length > 100) {
        res.status(400).json({ error: 'Full name must be between 1 and 100 characters' });
        return;
      }

      const ipAddress = getClientIp(req);
      await db.transaction(
        async (tx) => {
          await tx.execute('UPDATE users SET name = $1 WHERE id = $2', [rawName, user.id]);
          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'profile_update',
            details: { updatedFields: ['name'] },
            ipAddress,
          });
        },
        { exclusiveAudit: true }
      );

      res.status(200).json({
        user: {
          ...user,
          name: rawName,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/password', passwordLimiter, async (req, res, next) => {
    try {
      const user = req.user!;
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!currentPassword || !newPassword) {
        res.status(400).json({ error: 'Current password and new password are required' });
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be between 8 and 128 characters' });
        return;
      }
      if (currentPassword === newPassword) {
        res.status(400).json({ error: 'New password must differ from current password' });
        return;
      }

      const row = await db.queryOne<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE id = $1',
        [user.id]
      );
      if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
        res.status(401).json({ error: 'Current password is incorrect' });
        return;
      }

      const newHash = await hashPassword(newPassword);
      const nowIso = new Date().toISOString();
      const ipAddress = getClientIp(req);
      let revokedOthersCount = 0;

      await db.transaction(
        async (tx) => {
          await tx.execute('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, user.id]);
          const revokeRes = await tx.execute(
            `UPDATE sessions
             SET revoked_at = $1
             WHERE user_id = $2 AND id != $3 AND revoked_at IS NULL`,
            [nowIso, user.id, req.sessionId ?? '']
          );
          revokedOthersCount = revokeRes.changes;
          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'password_change',
            details: { revokedOtherSessions: revokedOthersCount },
            ipAddress,
          });
        },
        { exclusiveAudit: true }
      );

      res.status(200).json({
        ok: true,
        revokedOtherSessions: revokedOthersCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/sessions', async (req, res, next) => {
    try {
      const user = req.user!;
      const nowIso = new Date().toISOString();
      const rows = await db.query<{
        id: string;
        public_id: string | null;
        ip_address: string | null;
        user_agent: string | null;
        created_at: string;
        expires_at: string;
        revoked_at: string | null;
      }>(
        `SELECT id, public_id, ip_address, user_agent, created_at, expires_at, revoked_at
         FROM sessions
         WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > $2
         ORDER BY created_at DESC`,
        [user.id, nowIso]
      );

      res.status(200).json({
        sessions: rows.map((s) => ({
          id: s.public_id ?? s.id.slice(0, 12),
          ip_address: s.ip_address ?? 'unknown',
          user_agent: s.user_agent ?? 'unknown',
          created_at: s.created_at,
          expires_at: s.expires_at,
          is_current: s.id === req.sessionId,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sessions/revoke-others', async (req, res, next) => {
    try {
      const user = req.user!;
      const nowIso = new Date().toISOString();
      const ipAddress = getClientIp(req);
      let revokedCount = 0;

      await db.transaction(
        async (tx) => {
          const result = await tx.execute(
            `UPDATE sessions
             SET revoked_at = $1
             WHERE user_id = $2 AND id != $3 AND revoked_at IS NULL`,
            [nowIso, user.id, req.sessionId ?? '']
          );
          revokedCount = result.changes;
          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'session_revoke',
            details: { scope: 'other_sessions', revokedCount },
            ipAddress,
          });
        },
        { exclusiveAudit: true }
      );

      res.status(200).json({ ok: true, revokedCount });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/sessions/:publicId', async (req, res, next) => {
    try {
      const user = req.user!;
      const targetPublicId = req.params.publicId;
      const target = await db.queryOne<{ id: string; user_id: string; revoked_at: string | null }>(
        'SELECT id, user_id, revoked_at FROM sessions WHERE public_id = $1 AND user_id = $2',
        [targetPublicId, user.id]
      );

      if (!target || target.revoked_at !== null) {
        res.status(404).json({ error: 'Active session not found' });
        return;
      }
      if (target.id === req.sessionId) {
        res.status(400).json({ error: 'Use Sign Out to end your current session' });
        return;
      }

      const nowIso = new Date().toISOString();
      const ipAddress = getClientIp(req);

      await db.transaction(
        async (tx) => {
          await tx.execute('UPDATE sessions SET revoked_at = $1 WHERE id = $2', [nowIso, target.id]);
          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'session_revoke',
            details: { scope: 'single_session', targetPublicId },
            ipAddress,
          });
        },
        { exclusiveAudit: true }
      );

      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
