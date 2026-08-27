CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    login_id TEXT UNIQUE,
    password_hash TEXT,
    password_updated_at TIMESTAMPTZ,
    illustrative BOOLEAN NOT NULL DEFAULT FALSE,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL UNIQUE,
    aadhaar_hash TEXT NOT NULL,
    kyc_status TEXT NOT NULL,
    consent_state TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS login_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_updated_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS illustrative BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS users_login_id_idx ON users (LOWER(login_id)) WHERE login_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS passengers (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    age INT NOT NULL,
    gender TEXT NOT NULL,
    preference TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS consent_audit (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    consent_type TEXT NOT NULL,
    consent_version TEXT NOT NULL,
    status TEXT NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_history (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pnr TEXT NOT NULL,
    train_number TEXT NOT NULL,
    class_code TEXT NOT NULL,
    journey_date DATE NOT NULL,
    origin_code TEXT NOT NULL,
    destination_code TEXT NOT NULL,
    status TEXT NOT NULL,
    amount_paise BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS train_profiles (
    train_number TEXT PRIMARY KEY,
    train_name TEXT NOT NULL,
    profile JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_accounts (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    available_paise BIGINT NOT NULL DEFAULT 0 CHECK (available_paise >= 0),
    held_paise BIGINT NOT NULL DEFAULT 0 CHECK (held_paise >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_holds (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    status TEXT NOT NULL,
    reference TEXT NOT NULL,
    booking_ref TEXT,
    release_reason TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    captured_at TIMESTAMPTZ,
    released_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hold_id TEXT,
    booking_ref TEXT,
    entry_type TEXT NOT NULL,
    amount_paise BIGINT NOT NULL,
    reference TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS wallet_holds_user_idx ON wallet_holds (user_id, status);
CREATE INDEX IF NOT EXISTS wallet_ledger_user_idx ON wallet_ledger (user_id, created_at DESC);

INSERT INTO users (id, email, phone, aadhaar_hash, kyc_status, consent_state)
VALUES
    ('user-1', 'user1@example.com', '+919900000001', 'aadhaar-hash-user-1', 'verified', 'granted'),
    ('user-2', 'user2@example.com', '+919900000002', 'aadhaar-hash-user-2', 'verified', 'granted'),
    ('user-3', 'user3@example.com', '+919900000003', 'aadhaar-hash-user-3', 'pending', 'granted')
ON CONFLICT (id) DO NOTHING;

INSERT INTO users (
    id, login_id, password_hash, password_updated_at, illustrative,
    email, phone, aadhaar_hash, kyc_status, consent_state
)
VALUES
    (
        'user_000001', 'user_000001',
        '$2a$10$WsdAQObqsx/Hvil.4oGLmufCJRT1a40lKD151eHDCBgzPdU.bp1ly',
        NOW(), TRUE,
        'illustrative-1@platform10.invalid', '9000000001',
        'not-collected', 'verified', 'granted'
    ),
    (
        'user_000002', 'user_000002',
        '$2a$10$WsdAQObqsx/Hvil.4oGLmufCJRT1a40lKD151eHDCBgzPdU.bp1ly',
        NOW(), TRUE,
        'illustrative-2@platform10.invalid', '9000000002',
        'not-collected', 'verified', 'granted'
    ),
    (
        'user_000003', 'user_000003',
        '$2a$10$WsdAQObqsx/Hvil.4oGLmufCJRT1a40lKD151eHDCBgzPdU.bp1ly',
        NOW(), TRUE,
        'illustrative-3@platform10.invalid', '9000000003',
        'not-collected', 'verified', 'granted'
    )
ON CONFLICT (id) DO UPDATE
SET login_id = EXCLUDED.login_id,
    password_hash = EXCLUDED.password_hash,
    password_updated_at = EXCLUDED.password_updated_at,
    illustrative = EXCLUDED.illustrative;

INSERT INTO passengers (id, user_id, full_name, age, gender, preference)
VALUES
    ('passenger-1', 'user-1', 'Asha Sharma', 32, 'F', 'LB'),
    ('passenger-2', 'user-1', 'Rohan Sharma', 35, 'M', 'UB'),
    ('passenger-3', 'user-2', 'Neha Verma', 29, 'F', 'SL'),
    ('passenger-4', 'user-3', 'Kabir Singh', 41, 'M', 'LB')
ON CONFLICT (id) DO NOTHING;

INSERT INTO consent_audit (id, user_id, consent_type, consent_version, status)
VALUES
    ('consent-1', 'user-1', 'booking', 'v1', 'granted'),
    ('consent-2', 'user-2', 'booking', 'v1', 'granted'),
    ('consent-3', 'user-3', 'booking', 'v1', 'granted')
ON CONFLICT (id) DO NOTHING;

INSERT INTO wallet_accounts (user_id, available_paise, held_paise)
VALUES
    ('user-1', 250000, 0),
    ('user-2', 180000, 0),
    ('user-3', 90000, 0),
    ('user_000001', 300000, 0),
    ('user_000002', 180000, 0),
    ('user_000003', 90000, 0)
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO wallet_ledger (id, user_id, entry_type, amount_paise, reference, status)
VALUES
    ('wallet-topup-user-1', 'user-1', 'topup', 250000, 'seed-topup-user-1', 'completed'),
    ('wallet-topup-user-2', 'user-2', 'topup', 180000, 'seed-topup-user-2', 'completed'),
    ('wallet-topup-user-3', 'user-3', 'topup', 90000, 'seed-topup-user-3', 'completed'),
    ('wallet-topup-user-000001', 'user_000001', 'topup', 300000, 'seed-topup-user-000001', 'completed'),
    ('wallet-topup-user-000002', 'user_000002', 'topup', 180000, 'seed-topup-user-000002', 'completed'),
    ('wallet-topup-user-000003', 'user_000003', 'topup', 90000, 'seed-topup-user-000003', 'completed')
ON CONFLICT (id) DO NOTHING;

INSERT INTO booking_history (
    id, user_id, pnr, train_number, class_code, journey_date,
    origin_code, destination_code, status, amount_paise
)
VALUES
    ('history-1', 'user-1', 'PNR0000000001', '12001', 'SL', DATE '2026-08-29', 'NDLS', 'ALD', 'confirmed', 1000),
    ('history-2', 'user-2', 'PNR0000000002', '12951', 'CC', DATE '2026-08-30', 'MMCT', 'ST', 'confirmed', 1250),
    ('history-3', 'user-3', 'WL0000000001', '22691', '3A', DATE '2026-08-31', 'SBC', 'MAS', 'waitlisted', 1900)
ON CONFLICT (id) DO NOTHING;

INSERT INTO train_profiles (train_number, train_name, profile)
VALUES
    (
        '12001',
        'Tatkal Demo Express',
        '{
          "number":"12001",
          "name":"Tatkal Demo Express",
          "stops":[
            {"code":"NDLS","name":"New Delhi","sequence":1},
            {"code":"CNB","name":"Kanpur Central","sequence":2},
            {"code":"ALD","name":"Prayagraj Junction","sequence":3},
            {"code":"MGS","name":"Pt. Deen Dayal Upadhyaya Jn","sequence":4},
            {"code":"PNBE","name":"Patna Junction","sequence":5}
          ],
          "classes":[
            {"code":"SL","coaches":[{"id":"S1","berths":72},{"id":"S2","berths":72}]},
            {"code":"3A","coaches":[{"id":"B1","berths":64},{"id":"B2","berths":64}]}
          ]
        }'::jsonb
    ),
    (
        '12951',
        'West Coast Tatkal Special',
        '{
          "number":"12951",
          "name":"West Coast Tatkal Special",
          "stops":[
            {"code":"MMCT","name":"Mumbai Central","sequence":1},
            {"code":"BRC","name":"Vadodara Junction","sequence":2},
            {"code":"ST","name":"Surat","sequence":3},
            {"code":"BVI","name":"Borivali","sequence":4}
          ],
          "classes":[
            {"code":"CC","coaches":[{"id":"C1","berths":78},{"id":"C2","berths":78}]},
            {"code":"2S","coaches":[{"id":"D1","berths":102}]}
          ]
        }'::jsonb
    ),
    (
        '22691',
        'South Link Superfast',
        '{
          "number":"22691",
          "name":"South Link Superfast",
          "stops":[
            {"code":"SBC","name":"KSR Bengaluru","sequence":1},
            {"code":"KPD","name":"Katpadi Junction","sequence":2},
            {"code":"MAS","name":"Chennai Central","sequence":3},
            {"code":"BZA","name":"Vijayawada Junction","sequence":4},
            {"code":"WL","name":"Warangal","sequence":5},
            {"code":"SC","name":"Secunderabad Junction","sequence":6}
          ],
          "classes":[
            {"code":"SL","coaches":[{"id":"S1","berths":72},{"id":"S2","berths":72},{"id":"S3","berths":72}]},
            {"code":"3A","coaches":[{"id":"B1","berths":64},{"id":"B2","berths":64}]},
            {"code":"2A","coaches":[{"id":"A1","berths":48}]}
          ]
        }'::jsonb
    )
ON CONFLICT (train_number) DO NOTHING;
