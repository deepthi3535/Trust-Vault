import type { NextFunction, Request, Response } from 'express';
import type { DbClient } from '../db/types.js';
import { hashSessionToken } from '../services/security.js';

export const SESSION_COOKIE_NAME = 'tv_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  status: string;
  created_at: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionId?: string;
      sessionPublicId?: string;
    }
  }
}

export function shouldUseSecureCookie(req: Request): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function setSessionCookie(req: Request, res: Response, rawToken: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(req),
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(req),
    path: '/',
  });
}

export function createAuthMiddleware(db: DbClient) {
  async function attachSession(req: Request): Promise<boolean> {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof rawToken !== 'string' || rawToken.length < 32) {
      return false;
    }

    const sessionId = hashSessionToken(rawToken);
    const nowIso = new Date().toISOString();
    const row = await db.queryOne<{
      session_id: string;
      public_id: string | null;
      expires_at: string;
      revoked_at: string | null;
      user_id: string;
      email: string;
      name: string;
      role: 'user' | 'admin';
      status: string;
      created_at: string;
    }>(
      `SELECT s.id AS session_id, s.public_id, s.expires_at, s.revoked_at,
              u.id AS user_id, u.email, u.name, u.role, u.status, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = $1`,
      [sessionId]
    );

    if (!row || row.revoked_at !== null || row.expires_at <= nowIso || row.status !== 'active') {
      return false;
    }

    req.user = {
      id: row.user_id,
      email: row.email,
      name: row.name,
      role: row.role,
      status: row.status,
      created_at: row.created_at,
    };
    req.sessionId = row.session_id;
    req.sessionPublicId = row.public_id ?? row.session_id.slice(0, 12);
    return true;
  }

  return {
    requireAuth: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const ok = await attachSession(req);
        if (!ok) {
          res.status(401).json({ error: 'Authentication required' });
          return;
        }
        next();
      } catch (err) {
        next(err);
      }
    },
    requireAdmin: (req: Request, res: Response, next: NextFunction) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      if (req.user.role !== 'admin') {
        res.status(403).json({ error: 'Admin role required' });
        return;
      }
      next();
    },
  };
}
