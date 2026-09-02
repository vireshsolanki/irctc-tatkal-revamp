import { describe, expect, it } from "vitest";
import { RateLimiter, TokenBucket, sessionLimiter, ipLimiter } from "./rate-limit";

describe("rate-limit - TokenBucket and RateLimiter", () => {
  it("TokenBucket takes tokens and calculates retryAfterSec when empty", () => {
    let now = 1000;
    const bucket = new TokenBucket(2, 1 / 1000, () => now); // 1 token per second

    expect(bucket.take()).toEqual({ allowed: true, retryAfterSec: 0 });
    expect(bucket.take()).toEqual({ allowed: true, retryAfterSec: 0 });

    // Exhausted
    const denied = bucket.take();
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSec).toBe(1);

    // After 1 second (1000ms), 1 token should be refilled
    now += 1000;
    expect(bucket.take()).toEqual({ allowed: true, retryAfterSec: 0 });
  });

  it("sessionLimiter denies 21st call within 10 min and allows again after refill", () => {
    let fakeTime = 1_000_000;
    const limiter = sessionLimiter(() => fakeTime);

    // 20 calls allowed
    for (let i = 0; i < 20; i++) {
      const res = limiter.allow("sess_123");
      expect(res.allowed).toBe(true);
      expect(res.retryAfterSec).toBe(0);
    }

    // 21st call denied with retryAfterSec > 0
    const denied = limiter.allow("sess_123");
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSec).toBeGreaterThan(0);

    // In a 20 tokens / 600s bucket, 1 token refills every 30s.
    // Advance clock by retryAfterSec * 1000 ms
    fakeTime += denied.retryAfterSec * 1000;

    // Allowed again after refill
    const refilled = limiter.allow("sess_123");
    expect(refilled.allowed).toBe(true);
    expect(refilled.retryAfterSec).toBe(0);
  });

  it("ipLimiter allows 60 requests per 10 min and isolates different keys", () => {
    const fakeTime = 2_000_000;
    const limiter = ipLimiter(() => fakeTime);

    for (let i = 0; i < 60; i++) {
      expect(limiter.allow("1.2.3.4").allowed).toBe(true);
    }
    expect(limiter.allow("1.2.3.4").allowed).toBe(false);

    // Different IP still has full capacity
    expect(limiter.allow("5.6.7.8").allowed).toBe(true);
  });

  it("evicts idle buckets older than olderThanMs", () => {
    let fakeTime = 3_000_000;
    const limiter = new RateLimiter({
      capacity: 5,
      windowMs: 60_000,
      now: () => fakeTime,
    });

    limiter.allow("key_a");
    // Advance by 70s
    fakeTime += 70_000;
    limiter.allow("key_b");

    // Evict entries older than 60s
    limiter.evictIdle(60_000);

    // key_a was evicted so it gets a fresh bucket with full capacity (5 takes)
    for (let i = 0; i < 5; i++) {
      expect(limiter.allow("key_a").allowed).toBe(true);
    }
  });
});
