const { RateLimiterMemory } = require('rate-limiter-flexible');
const logger = require('./logger');

const rateLimiter = new RateLimiterMemory({
  keyGenerator: (req) => req.ip,
  points: process.env.RATE_LIMIT_MAX_REQUESTS || 100, // Number of requests
  duration: (process.env.RATE_LIMIT_WINDOW_MS || 900000) / 1000, // Per duration in seconds
  blockDuration: 60, // Block for 60 seconds if limit exceeded
});

const rateLimiterMiddleware = async (req, res, next) => {
  try {
    await rateLimiter.consume(req.ip);
    next();
  } catch (rejRes) {
    const secs = Math.round(rejRes.msBeforeNext / 1000) || 1;
    
    logger.warn(`Rate limit exceeded for IP: ${req.ip}`, {
      ip: req.ip,
      url: req.url,
      userAgent: req.get('User-Agent'),
      retryAfter: secs,
    });
    
    res.set('Retry-After', String(secs));
    res.status(429).json({
      success: false,
      error: 'Too Many Requests',
      message: `Rate limit exceeded. Try again in ${secs} seconds.`,
      retryAfter: secs,
    });
  }
};

module.exports = rateLimiterMiddleware;
