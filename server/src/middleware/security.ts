import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

/**
 * Recursively strips MongoDB operator keys ($ and .) from untrusted input
 * to protect against NoSQL operator injection without mutating read-only getters.
 */
function stripDangerousKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripDangerousKeys);
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      clean[k] = stripDangerousKeys(v);
    }
    return clean;
  }
  return value;
}

export function sanitizeInputMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    req.body = stripDangerousKeys(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    for (const key of Object.keys(req.params)) {
      const val = req.params[key];
      if (typeof val === 'string') {
        req.params[key] = val.replace(/[$]/g, '');
      }
    }
  }
  next();
}

export const generalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.nodeEnv === 'test' ? 1000 : 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many API requests; please retry shortly.' },
});

export const heavySwarmLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.nodeEnv === 'test' ? 200 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Swarm orchestration rate limit reached; please wait before re-triggering.' },
});

export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Unexpected internal error';
}
