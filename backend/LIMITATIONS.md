# Authentication limitations

- Passwords use bcrypt's default cost (10). Login throughput measurements must
  include that CPU cost.
- Access-token logout revocation is process-local and is lost on restart; the
  short access-token lifetime limits the exposure.
- CAPTCHA media is deterministic from the challenge ID and signing secret, so
  any node can render it. The answer HMAC is one-use and remains in Redis for
  two minutes.
- Demo accounts are illustrative only. `go run ./cmd/seed-users` reads
  `DATABASE_URL` and creates 100,000 users sharing the documented demo password.
- No real IRCTC credentials, CAPTCHA service, Aadhaar number, or payment
  provider is used.
