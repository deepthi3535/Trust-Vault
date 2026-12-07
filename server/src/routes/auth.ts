import crypto from 'node:crypto';
import { Router } from 'express';
import type { DbClient } from '../db/types.js';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  clearSessionCookie,
  createAuthMiddleware,
  setSessionCookie,
} from '../middleware/auth.js';
import { appendAuditLog } from '../services/audit.js';
import {
  generateOpaqueToken,
  getClientIp,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../services/security.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createAuthRouter(db: DbClient): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(db);

  router.post('/register', async (req, res, next) => {
    try {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!EMAIL_RE.test(rawEmail)) {
        res.status(400).json({ error: 'Valid email address is required' });
        return;
      }
      if (rawName.length < 1 || rawName.length > 100) {
        res.status(400).json({ error: 'Name must be between 1 and 100 characters' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters' });
        return;
      }

      const existing = await db.queryOne<{ id: string }>('SELECT id FROM users WHERE email = $1', [rawEmail]);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }

      const userId = crypto.randomUUID();
      const passwordHash = await hashPassword(password);
      const rawToken = generateOpaqueToken(32);
      const sessionId = hashSessionToken(rawToken);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
      const ipAddress = getClientIp(req);

      await db.transaction(
        async (tx) => {
          await tx.execute(
            `INSERT INTO users (id, email, name, password_hash, role, created_at)
             VALUES ($1, $2, $3, $4, 'user', $5)`,
            [userId, rawEmail, rawName, passwordHash, now.toISOString()]
          );
          await tx.execute(
            `INSERT INTO sessions (id, user_id, created_at, expires_at, revoked_at)
             VALUES ($1, $2, $3, $4, NULL)`,
            [sessionId, userId, now.toISOString(), expiresAt.toISOString()]
          );
          await appendAuditLog(tx, {
            actorId: userId,
            actorEmail: rawEmail,
            action: 'register',
            details: { role: 'user' },
            ipAddress,
          });
        },
        { exclusiveAudit: true }
      );

      setSessionCookie(req, res, rawToken, expiresAt);
      res.status(201).json({
        user: {
          id: userId,
          email: rawEmail,
          name: rawName,
          role: 'user',
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!rawEmail || !password) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
      }

      const user = await db.queryOne<{
        id: string;
        email: string;
        name: string;
        password_hash: string;
        role: 'user' | 'admin';
      }>('SELECT id, email, name, password_hash, role FROM users WHERE email = $1', [rawEmail]);

      if (!user) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const valid = await verifyPassword(password, user.password_hash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const rawToken = generateOpaqueToken(32);
      const sessionId = hashSessionToken(rawToken);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
      const ipAddress = getClientIp(req);

      await db.transaction(
        async (tx) => {
          await tx.execute(
            `INSERT INTO sessions (id, user_id, created_at, expires_at, revoked_at)
             VALUES ($1, $2, $3, $4, NULL)`,
            [sessionId, user.id, now.toISOString(), expiresAt.toISOString()]
          );
          await appendAuditLog(tx, {
            actorId: user.id,
            actorEmail: user.email,
            action: 'login',
            details: { role: user.role },
            ipAddress,
          });
        },
        { exclusiveAudit: true }
      );

      setSessionCookie(req, res, rawToken, expiresAt);
      res.status(200).json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
      if (typeof rawToken === 'string' && rawToken.length >= 32) {
        const sessionId = hashSessionToken(rawToken);
        const session = await db.queryOne<{ user_id: string; email: string; revoked_at: string | null }>(
          `SELECT s.user_id, u.email, s.revoked_at
           FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.id = $1`,
          [sessionId]
        );

        if (session && session.revoked_at === null) {
          const nowIso = new Date().toISOString();
          const ipAddress = getClientIp(req);
          await db.transaction(
            async (tx) => {
              await tx.execute('UPDATE sessions SET revoked_at = $1 WHERE id = $2', [nowIso, sessionId]);
              await appendAuditLog(tx, {
                actorId: session.user_id,
                actorEmail: session.email,
                action: 'logout',
                ipAddress,
              });
            },
            { exclusiveAudit: true }
          );
        }
      }

      clearSessionCookie(req, res);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.status(200).json({ user: req.user });
  });

  return router;
}
