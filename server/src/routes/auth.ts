import crypto from 'node:crypto';
import { Router } from 'express';
import type { DbClient, DbExecutor } from '../db/types.js';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  clearSessionCookie,
  createAuthMiddleware,
  setSessionCookie,
} from '../middleware/auth.js';
import { LoginThrottle } from '../middleware/loginThrottle.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { appendAuditLog, recordStandaloneAudit } from '../services/audit.js';
import { validatePasswordPolicy } from '../services/passwordPolicy.js';
import {
  generateOpaqueToken,
  getClientIp,
  hashPassword,
  hashSessionToken,
  needsPasswordRehash,
  verifyPassword,
} from '../services/security.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface AuthRouterOptions {
  disableRateLimit?: boolean;
  onPasswordResetToken?: (info: { email: string; token: string; expiresAt: string }) => Promise<void> | void;
}

async function revokePresentedSessionIfAny(tx: DbExecutor, rawCookieToken: unknown, nowIso: string): Promise<void> {
  if (typeof rawCookieToken !== 'string' || rawCookieToken.length < 32) return;
  const oldSessionId = hashSessionToken(rawCookieToken);
  await tx.execute(
    'UPDATE sessions SET revoked_at = $1 WHERE id = $2 AND revoked_at IS NULL',
    [nowIso, oldSessionId]
  );
}

export function createAuthRouter(db: DbClient, options: AuthRouterOptions = {}): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(db);

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 30,
    keyPrefix: 'auth',
    message: 'Too many authentication attempts. Please try again later.',
    disabled: options.disableRateLimit,
  });

  const resetRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 10,
    keyPrefix: 'reset',
    message: 'Too many password reset requests. Please try again later.',
    disabled: options.disableRateLimit,
  });

  const loginThrottle = new LoginThrottle({
    maxFailures: 5,
    windowMs: 15 * 60 * 1000,
    cooldownMs: 60 * 1000,
    disabled: options.disableRateLimit,
  });

  router.post('/register', authRateLimiter, async (req, res, next) => {
    try {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const hasConfirm = req.body && Object.prototype.hasOwnProperty.call(req.body, 'confirmPassword');

      if (!EMAIL_RE.test(rawEmail) || rawEmail.length > 254) {
        res.status(400).json({ error: 'Valid email address is required' });
        return;
      }
      if (rawName.length < 1 || rawName.length > 100) {
        res.status(400).json({ error: 'Name must be between 1 and 100 characters' });
        return;
      }
      if (hasConfirm && req.body.confirmPassword !== password) {
        res.status(400).json({ error: 'Passwords do not match' });
        return;
      }

      const policyCheck = validatePasswordPolicy(password, { email: rawEmail, name: rawName });
      if (!policyCheck.valid) {
        res.status(400).json({ error: policyCheck.error });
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
      const sessionPublicId = crypto.randomUUID();
      const now = new Date();
      const nowIso = now.toISOString();
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
      const ipAddress = getClientIp(req);
      const userAgent = String(req.headers['user-agent'] || 'unknown').slice(0, 200);
      const presentedCookie = req.cookies?.[SESSION_COOKIE_NAME];

      await db.transaction(
        async (tx) => {
          await revokePresentedSessionIfAny(tx, presentedCookie, nowIso);
          await tx.execute(
            `INSERT INTO users (id, email, name, password_hash, role, status, created_at)
             VALUES ($1, $2, $3, $4, 'user', 'active', $5)`,
            [userId, rawEmail, rawName, passwordHash, nowIso]
          );
          await tx.execute(
            `INSERT INTO sessions (id, public_id, user_id, ip_address, user_agent, created_at, expires_at, revoked_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, NULL)`,
            [sessionId, sessionPublicId, userId, ipAddress, userAgent, nowIso, expiresAt.toISOString()]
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
          status: 'active',
          created_at: nowIso,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', authRateLimiter, async (req, res, next) => {
    try {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const ipAddress = getClientIp(req);

      if (!rawEmail || !password) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
      }

      const throttleStatus = loginThrottle.checkBlocked(rawEmail);
      if (throttleStatus.blocked) {
        res.setHeader('Retry-After', String(throttleStatus.retryAfterSec));
        await recordStandaloneAudit(db, {
          actorId: null,
          actorEmail: rawEmail,
          action: 'login_failed',
          details: { reason: 'temporary_throttle' },
          ipAddress,
        });
        res.status(429).json({
          error: 'Too many failed login attempts. Please wait briefly before trying again.',
        });
        return;
      }

      const user = await db.queryOne<{
        id: string;
        email: string;
        name: string;
        password_hash: string;
        role: 'user' | 'admin';
        status: string;
        created_at: string;
      }>('SELECT id, email, name, password_hash, role, status, created_at FROM users WHERE email = $1', [rawEmail]);

      if (!user || user.status !== 'active') {
        loginThrottle.recordFailure(rawEmail);
        await recordStandaloneAudit(db, {
          actorId: null,
          actorEmail: rawEmail,
          action: 'login_failed',
          details: { reason: 'invalid_credentials' },
          ipAddress,
        });
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const valid = await verifyPassword(password, user.password_hash);
      if (!valid) {
        loginThrottle.recordFailure(rawEmail);
        await recordStandaloneAudit(db, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'login_failed',
          details: { reason: 'invalid_password' },
          ipAddress,
        });
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      loginThrottle.recordSuccess(rawEmail);

      // Transparently upgrade legacy scrypt hashes to Argon2id on successful login
      const upgradedHash = needsPasswordRehash(user.password_hash) ? await hashPassword(password) : null;

      const rawToken = generateOpaqueToken(32);
      const sessionId = hashSessionToken(rawToken);
      const sessionPublicId = crypto.randomUUID();
      const now = new Date();
      const nowIso = now.toISOString();
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
      const userAgent = String(req.headers['user-agent'] || 'unknown').slice(0, 200);
      const presentedCookie = req.cookies?.[SESSION_COOKIE_NAME];

      await db.transaction(
        async (tx) => {
          await revokePresentedSessionIfAny(tx, presentedCookie, nowIso);
          if (upgradedHash) {
            await tx.execute('UPDATE users SET password_hash = $1 WHERE id = $2', [upgradedHash, user.id]);
          }
          await tx.execute(
            `INSERT INTO sessions (id, public_id, user_id, ip_address, user_agent, created_at, expires_at, revoked_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, NULL)`,
            [sessionId, sessionPublicId, user.id, ipAddress, userAgent, nowIso, expiresAt.toISOString()]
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
          status: user.status,
          created_at: user.created_at,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/forgot-password', resetRateLimiter, async (req, res, next) => {
    try {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!EMAIL_RE.test(rawEmail)) {
        res.status(400).json({ error: 'Valid email address is required' });
        return;
      }

      const user = await db.queryOne<{ id: string; email: string; status: string }>(
        'SELECT id, email, status FROM users WHERE email = $1',
        [rawEmail]
      );

      if (user && user.status === 'active') {
        const rawResetToken = generateOpaqueToken(32);
        const tokenHash = hashSessionToken(rawResetToken);
        const now = new Date();
        const nowIso = now.toISOString();
        const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS).toISOString();
        const ipAddress = getClientIp(req);

        await db.transaction(
          async (tx) => {
            await tx.execute(
              'UPDATE password_reset_tokens SET used_at = $1 WHERE user_id = $2 AND used_at IS NULL',
              [nowIso, user.id]
            );
            await tx.execute(
              `INSERT INTO password_reset_tokens (id, user_id, token_hash, created_at, expires_at, used_at)
               VALUES ($1, $2, $3, $4, $5, NULL)`,
              [crypto.randomUUID(), user.id, tokenHash, nowIso, expiresAt]
            );
            await appendAuditLog(tx, {
              actorId: user.id,
              actorEmail: user.email,
              action: 'password_reset_requested',
              ipAddress,
            });
          },
          { exclusiveAudit: true }
        );

        if (options.onPasswordResetToken) {
          await options.onPasswordResetToken({ email: user.email, token: rawResetToken, expiresAt });
        }
      }

      // Always return generic response regardless of whether account exists
      res.status(200).json({
        ok: true,
        message: 'If an account exists for that email, password reset instructions have been issued.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reset-password', resetRateLimiter, async (req, res, next) => {
    try {
      const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      const hasConfirm = req.body && Object.prototype.hasOwnProperty.call(req.body, 'confirmPassword');

      if (!rawToken || rawToken.length < 32) {
        res.status(400).json({ error: 'Invalid or expired password reset token' });
        return;
      }
      if (hasConfirm && req.body.confirmPassword !== newPassword) {
        res.status(400).json({ error: 'Passwords do not match' });
        return;
      }

      const tokenHash = hashSessionToken(rawToken);
      const nowIso = new Date().toISOString();

      const resetRow = await db.queryOne<{
        id: string;
        user_id: string;
        expires_at: string;
        used_at: string | null;
        email: string;
        name: string;
        status: string;
      }>(
        `SELECT r.id, r.user_id, r.expires_at, r.used_at, u.email, u.name, u.status
         FROM password_reset_tokens r
         JOIN users u ON u.id = r.user_id
         WHERE r.token_hash = $1`,
        [tokenHash]
      );

      if (!resetRow || resetRow.used_at !== null || resetRow.expires_at <= nowIso || resetRow.status !== 'active') {
        res.status(400).json({ error: 'Invalid or expired password reset token' });
        return;
      }

      const policyCheck = validatePasswordPolicy(newPassword, {
        email: resetRow.email,
        name: resetRow.name,
      });
      if (!policyCheck.valid) {
        res.status(400).json({ error: policyCheck.error });
        return;
      }

      const newPasswordHash = await hashPassword(newPassword);
      const ipAddress = getClientIp(req);

      const applied = await db.transaction(
        async (tx) => {
          const markUsed = await tx.execute(
            'UPDATE password_reset_tokens SET used_at = $1 WHERE id = $2 AND used_at IS NULL',
            [nowIso, resetRow.id]
          );
          if (markUsed.changes !== 1) {
            return false;
          }

          await tx.execute('UPDATE users SET password_hash = $1 WHERE id = $2', [
            newPasswordHash,
            resetRow.user_id,
          ]);
          const revokeRes = await tx.execute(
            'UPDATE sessions SET revoked_at = $1 WHERE user_id = $2 AND revoked_at IS NULL',
            [nowIso, resetRow.user_id]
          );
          await appendAuditLog(tx, {
            actorId: resetRow.user_id,
            actorEmail: resetRow.email,
            action: 'password_reset',
            details: { revokedSessions: revokeRes.changes },
            ipAddress,
          });
          return true;
        },
        { exclusiveAudit: true }
      );

      if (!applied) {
        res.status(400).json({ error: 'Invalid or expired password reset token' });
        return;
      }

      clearSessionCookie(req, res);
      res.status(200).json({ ok: true, message: 'Password has been reset successfully.' });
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
