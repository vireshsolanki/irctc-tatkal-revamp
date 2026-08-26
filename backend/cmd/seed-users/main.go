package main

import (
	"context"
	"database/sql"
	"fmt"
	"os"

	_ "github.com/jackc/pgx/v5/stdlib"
	"golang.org/x/crypto/bcrypt"
)

func main() {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		panic("DATABASE_URL is required")
	}
	db, err := sql.Open("pgx", url)
	if err != nil {
		panic(err)
	}
	defer db.Close()
	hash, err := bcrypt.GenerateFromPassword([]byte("demo-pass-2026"), bcrypt.DefaultCost)
	if err != nil {
		panic(err)
	}
	_, err = db.ExecContext(context.Background(), `
		INSERT INTO users (id, login_id, password_hash, password_updated_at, email, phone, aadhaar_hash, kyc_status, consent_state, illustrative)
		SELECT 'user_' || lpad(n::text, 6, '0'), 'user_' || lpad(n::text, 6, '0'), $1, NOW(),
		       'illustrative-' || n || '@platform10.invalid', '9' || lpad(n::text, 9, '0'),
		       'not-collected', 'verified', 'granted', TRUE
		FROM generate_series(1, 100000) AS n
		ON CONFLICT (id) DO UPDATE SET login_id=EXCLUDED.login_id, password_hash=EXCLUDED.password_hash,
		password_updated_at=EXCLUDED.password_updated_at, illustrative=TRUE`, string(hash))
	if err != nil {
		panic(err)
	}
	fmt.Println("seeded 100000 illustrative users")
}
