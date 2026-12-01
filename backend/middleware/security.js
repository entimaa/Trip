// Lightweight security middleware (no external dependency).
const buckets = new Map();

// Periodically drop expired buckets so the map does not grow forever.
const sweeper = setInterval(
  () => {
    const now = Date.now();
    for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
  },
  5 * 60 * 1000
);
sweeper.unref?.();

function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}

/**
 * In-memory fixed-window rate limiter.
 * `name` separates limiters that are mounted on the same base URL
 * (for example a strict limiter only for /forgot-password).
 */
function rateLimit({ windowMs = 15 * 60 * 1000, max = 300, name = '', message } = {}) {
  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') return next();
    const now = Date.now();
    const key = `${name || req.baseUrl || ''}:${req.ip}`;
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    current.count += 1;
    if (current.count > max) {
      const retryAfter = Math.ceil((current.resetAt - now) / 1000);
      res.setHeader('Retry-After', retryAfter);
      return res.status(429).json({
        code: 'RATE_LIMITED',
        retryAfter,
        message: message || 'Too many requests. Please try again shortly.'
      });
    }
    next();
  };
}

module.exports = { securityHeaders, rateLimit };
