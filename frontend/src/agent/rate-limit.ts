export class TokenBucket {
  private tokens: number;
  private lastRefill: number;

  constructor(
    public capacity: number,
    public refillPerMs: number,
    private now: () => number = () => Date.now(),
  ) {
    this.tokens = capacity;
    this.lastRefill = this.now();
  }

  take(): { allowed: boolean; retryAfterSec: number } {
    const currentTime = this.now();
    const elapsed = Math.max(0, currentTime - this.lastRefill);
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerMs);
    this.lastRefill = currentTime;

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return { allowed: true, retryAfterSec: 0 };
    }

    const deficit = 1 - this.tokens;
    const waitMs = deficit / this.refillPerMs;
    const retryAfterSec = Math.max(1, Math.ceil(waitMs / 1000));
    return { allowed: false, retryAfterSec };
  }
}

export interface RateLimiterOptions {
  capacity: number;
  windowMs: number;
  now?: () => number;
}

export class RateLimiter {
  private buckets = new Map<string, { bucket: TokenBucket; lastAccess: number }>();
  private capacity: number;
  private windowMs: number;
  private now: () => number;
  private refillPerMs: number;

  constructor(opts: RateLimiterOptions) {
    this.capacity = opts.capacity;
    this.windowMs = opts.windowMs;
    this.now = opts.now ?? (() => Date.now());
    this.refillPerMs = opts.capacity / opts.windowMs;
  }

  allow(key: string): { allowed: boolean; retryAfterSec: number } {
    const currentTime = this.now();
    let entry = this.buckets.get(key);
    if (!entry) {
      entry = {
        bucket: new TokenBucket(this.capacity, this.refillPerMs, this.now),
        lastAccess: currentTime,
      };
      this.buckets.set(key, entry);
    }
    entry.lastAccess = currentTime;
    return entry.bucket.take();
  }

  evictIdle(olderThanMs: number): void {
    const currentTime = this.now();
    for (const [key, entry] of this.buckets.entries()) {
      if (currentTime - entry.lastAccess > olderThanMs) {
        this.buckets.delete(key);
      }
    }
  }
}

export function sessionLimiter(now?: () => number): RateLimiter {
  return new RateLimiter({
    capacity: 20,
    windowMs: 10 * 60 * 1000,
    now,
  });
}

export function ipLimiter(now?: () => number): RateLimiter {
  return new RateLimiter({
    capacity: 60,
    windowMs: 10 * 60 * 1000,
    now,
  });
}

export function sttLimiter(now?: () => number): RateLimiter {
  return new RateLimiter({
    capacity: 60,
    windowMs: 60 * 1000,
    now,
  });
}
