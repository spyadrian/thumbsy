import type { AdminError } from '@thumbsy/contract';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';

const unauthorized: AdminError = { error: 'unauthorized' };

/**
 * Lets a maintainer operation through only with the header
 * `Authorization: Bearer <admin secret>`. Without a configured secret, every
 * request is refused.
 */
export function adminAuth(adminSecret: string | undefined): MiddlewareHandler {
  return async (c, next) => {
    const header = c.req.header('Authorization') ?? '';
    const token = header.startsWith('Bearer ')
      ? header.slice('Bearer '.length)
      : undefined;
    if (
      !adminSecret ||
      token === undefined ||
      !sameSecret(token, adminSecret)
    ) {
      return c.json(unauthorized, 401);
    }
    await next();
  };
}

/** Compares in constant time; hashing first makes both sides the same length. */
function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}
