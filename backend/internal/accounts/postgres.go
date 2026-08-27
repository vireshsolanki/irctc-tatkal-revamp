package accounts

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

type Config struct {
	DatabaseURL  string
	MaxOpenConns int
	MaxIdleConns int
}

type Store struct {
	db *sql.DB
}

type User struct {
	ID           string
	Email        string
	Phone        string
	AadhaarHash  string
	KYCStatus    string
	ConsentState string
}

type Credential struct {
	ID           string
	LoginID      string
	PasswordHash string
}

var ErrCredentialNotFound = sql.ErrNoRows

// LookupCredential is intentionally narrow so the auth package cannot depend
// on account-plane profile data or accidentally put it on the booking path.
func (s *Store) LookupCredential(ctx context.Context, loginID string) (Credential, error) {
	var c Credential
	err := s.db.QueryRowContext(ctx, `SELECT id, login_id, password_hash FROM users WHERE login_id = $1`, strings.ToLower(strings.TrimSpace(loginID))).Scan(&c.ID, &c.LoginID, &c.PasswordHash)
	if errors.Is(err, sql.ErrNoRows) {
		return Credential{}, ErrCredentialNotFound
	}
	if err != nil {
		return Credential{}, fmt.Errorf("accounts: lookup credential: %w", err)
	}
	return c, nil
}

type Passenger struct {
	ID         string
	UserID     string
	FullName   string
	Age        int
	Gender     string
	Preference string
}

type BookingHistory struct {
	ID              string
	UserID          string
	PNR             string
	TrainNumber     string
	ClassCode       string
	JourneyDate     time.Time
	OriginCode      string
	DestinationCode string
	Status          string
	AmountPaise     int64
}

func Open(cfg Config) (*Store, error) {
	if strings.TrimSpace(cfg.DatabaseURL) == "" {
		return nil, fmt.Errorf("accounts: database URL is required")
	}
	db, err := sql.Open("pgx", cfg.DatabaseURL)
	if err != nil {
		return nil, fmt.Errorf("accounts: open database: %w", err)
	}
	if cfg.MaxOpenConns > 0 {
		db.SetMaxOpenConns(cfg.MaxOpenConns)
	}
	if cfg.MaxIdleConns > 0 {
		db.SetMaxIdleConns(cfg.MaxIdleConns)
	}
	return &Store{db: db}, nil
}

func OpenFromEnv() (*Store, error) {
	return Open(Config{
		DatabaseURL:  strings.TrimSpace(os.Getenv("DATABASE_URL")),
		MaxOpenConns: getenvInt("DATABASE_MAX_OPEN_CONNS", 8),
		MaxIdleConns: getenvInt("DATABASE_MAX_IDLE_CONNS", 4),
	})
}

func (s *Store) Close() error {
	if s == nil || s.db == nil {
		return nil
	}
	return s.db.Close()
}

func (s *Store) Ping(ctx context.Context) error {
	if s == nil || s.db == nil {
		return fmt.Errorf("accounts: store is not initialised")
	}
	return s.db.PingContext(ctx)
}

func (s *Store) UpsertUser(ctx context.Context, user User) error {
	_, err := s.db.ExecContext(ctx, `
		INSERT INTO users (id, email, phone, aadhaar_hash, kyc_status, consent_state)
		VALUES ($1, $2, $3, $4, $5, $6)
		ON CONFLICT (id) DO UPDATE SET
			email = EXCLUDED.email,
			phone = EXCLUDED.phone,
			aadhaar_hash = EXCLUDED.aadhaar_hash,
			kyc_status = EXCLUDED.kyc_status,
			consent_state = EXCLUDED.consent_state
	`, user.ID, user.Email, user.Phone, user.AadhaarHash, user.KYCStatus, user.ConsentState)
	if err != nil {
		return fmt.Errorf("accounts: upsert user %s: %w", user.ID, err)
	}
	return nil
}

func (s *Store) UpsertPassenger(ctx context.Context, passenger Passenger) error {
	_, err := s.db.ExecContext(ctx, `
		INSERT INTO passengers (id, user_id, full_name, age, gender, preference)
		VALUES ($1, $2, $3, $4, $5, $6)
		ON CONFLICT (id) DO UPDATE SET
			full_name = EXCLUDED.full_name,
			age = EXCLUDED.age,
			gender = EXCLUDED.gender,
			preference = EXCLUDED.preference
	`, passenger.ID, passenger.UserID, passenger.FullName, passenger.Age, passenger.Gender, passenger.Preference)
	if err != nil {
		return fmt.Errorf("accounts: upsert passenger %s: %w", passenger.ID, err)
	}
	return nil
}

func (s *Store) RecordBooking(ctx context.Context, booking BookingHistory) error {
	_, err := s.db.ExecContext(ctx, `
		INSERT INTO booking_history (
			id, user_id, pnr, train_number, class_code, journey_date,
			origin_code, destination_code, status, amount_paise
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
		ON CONFLICT (id) DO UPDATE SET
			status = EXCLUDED.status,
			amount_paise = EXCLUDED.amount_paise
	`, booking.ID, booking.UserID, booking.PNR, booking.TrainNumber, booking.ClassCode, booking.JourneyDate,
		booking.OriginCode, booking.DestinationCode, booking.Status, booking.AmountPaise)
	if err != nil {
		return fmt.Errorf("accounts: record booking %s: %w", booking.ID, err)
	}
	return nil
}

func getenvInt(key string, fallback int) int {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	return parsed
}
