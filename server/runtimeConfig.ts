// Runtime configuration shared across the API gateway.
// GEMINI_MODEL lets you switch the Gemini model without code changes (set it in Render env vars).
export const GEMINI_MODEL: string = (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim();

// Build metadata. Render sets RENDER_GIT_COMMIT automatically on every deploy.
export const BUILD_INFO = {
  gitCommit: (process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'local').slice(0, 12),
  startedAt: new Date().toISOString(),
};

// Simple in-memory fixed-window rate limiter (per IP). Good enough for a single Render instance.
export function createRateLimiter(opts: { windowMs: number; max: number; message?: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: any, res: any, next: () => void) => {
    const fwd = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = fwd || req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = hits.get(ip);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + opts.windowMs };
      hits.set(ip, entry);
    }
    entry.count++;
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now >= v.resetAt) hits.delete(k);
    }
    if (entry.count > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({ error: opts.message || 'Too many requests. Please wait a minute and try again.' });
      return;
    }
    next();
  };
}
