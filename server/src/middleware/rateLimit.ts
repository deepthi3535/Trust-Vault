import type { NextFunction, Request, Response } from 'express';
import { getClientIp } from '../services/security.js';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  message?: string;
  disabled?: boolean;
}

export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, number[]>();

  // Periodically prune expired keys so memory stays bounded
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }, Math.max(options.windowMs, 60_000));
  cleanupTimer.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    if (options.disabled) {
      next();
      return;
    }

    const now = Date.now();
    const cutoff = now - options.windowMs;
    const ip = getClientIp(req);
    const key = `${options.keyPrefix}:${ip}`;
    const recent = (buckets.get(key) ?? []).filter((t) => t > cutoff);

    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - recent.length)));

    if (recent.length >= options.maxRequests) {
      const retryAfterSec = Math.ceil((recent[0] + options.windowMs - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      res.status(429).json({
        error: options.message ?? 'Too many requests. Please wait and try again.',
      });
      return;
    }

    recent.push(now);
    buckets.set(key, recent);
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - recent.length)));
    next();
  };
}
