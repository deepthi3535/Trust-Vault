import type { NextFunction, Request, Response } from 'express';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function createCsrfProtection(allowedCorsOrigins: string[]) {
  const allowedOriginSet = new Set(allowedCorsOrigins);

  return (req: Request, res: Response, next: NextFunction) => {
    if (!MUTATING_METHODS.has(req.method)) {
      next();
      return;
    }

    const fetchSite = req.headers['sec-fetch-site'];
    if (fetchSite === 'cross-site') {
      res.status(403).json({ error: 'Cross-site state-changing request blocked' });
      return;
    }

    const originHeader = req.headers.origin;
    if (typeof originHeader === 'string' && originHeader.length > 0) {
      if (allowedOriginSet.has(originHeader)) {
        next();
        return;
      }

      const host = req.get('host');
      try {
        const originUrl = new URL(originHeader);
        if (host && originUrl.host === host) {
          next();
          return;
        }
      } catch {
        // Invalid Origin header falls through to reject
      }

      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }

    next();
  };
}
