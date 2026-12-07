import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import multer from 'multer';
import type { DbClient } from './db/types.js';
import { createAuditRouter } from './routes/audit.js';
import { createAuthRouter } from './routes/auth.js';
import { createDocumentsRouter } from './routes/documents.js';
import { createSharesRouter } from './routes/shares.js';
import { hashPassword } from './services/security.js';

export interface CreateAppOptions {
  staticDir?: string;
}

export function createApp(db: DbClient, options: CreateAppOptions = {}): express.Express {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          frameSrc: ["'self'", 'blob:'],
          objectSrc: ["'self'", 'blob:'],
        },
      },
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    try {
      await db.queryOne('SELECT 1 AS ok');
      res.status(200).json({ ok: true, dialect: db.dialect });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/documents', createDocumentsRouter(db));
  app.use('/api/shares', createSharesRouter(db));
  app.use('/api/audit', createAuditRouter(db));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  const staticDir = options.staticDir;
  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'File exceeds maximum allowed size (15 MB)' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }

    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

export async function ensureSeededAdmin(db: DbClient): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) return;

  const existing = await db.queryOne<{ id: string }>('SELECT id FROM users WHERE email = $1', [adminEmail]);
  if (existing) return;

  const passwordHash = await hashPassword(adminPassword);
  await db.execute(
    `INSERT INTO users (id, email, name, password_hash, role, created_at)
     VALUES ($1, $2, $3, $4, 'admin', $5)`,
    [crypto.randomUUID(), adminEmail, 'System Admin', passwordHash, new Date().toISOString()]
  );
}
