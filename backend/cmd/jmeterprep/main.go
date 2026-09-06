package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/csv"
	"encoding/json"
	"flag"
	"fmt"
	"hash/fnv"
	"io"
	"math/rand"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
	_ "github.com/jackc/pgx/v5/stdlib"

	"tatkal/internal/inventory"
)

const (
	defaultPasswordHash = "$2a$10$WsdAQObqsx/Hvil.4oGLmufCJRT1a40lKD151eHDCBgzPdU.bp1ly"
	defaultPassword     = "demo-pass-2026"
	defaultSeed         = 20260828
	defaultUserPrefix   = "load_20260828"
	walletTopupPaise    = int64(500_000)
	tokenTTLSeconds     = 7200
)

type bookingSeed struct {
	Scenario        string `json:"scenario"`
	UserID          string `json:"user_id"`
	LoginID         string `json:"login_id"`
	AccessToken     string `json:"access_token"`
	TrainNumber     string `json:"train_number"`
	ClassCode       string `json:"class_code"`
	OriginCode      string `json:"origin_code"`
	DestinationCode string `json:"destination_code"`
	JourneyDate     string `json:"journey_date"`
	AmountPaise     int64  `json:"amount_paise"`
	IdempotencyKey  string `json:"idempotency_key"`
	BookingToken    string `json:"booking_token"`
	PaymentToken    string `json:"payment_token"`
	BeaconProof     string `json:"beacon_proof"`
}

type bookingTarget struct {
	TrainNumber     string `json:"train_number"`
	TrainName       string `json:"train_name"`
	ClassCode       string `json:"class_code"`
	OriginCode      string `json:"origin_code"`
	DestinationCode string `json:"destination_code"`
	JourneyDate     string `json:"journey_date"`
	FareRupees      int    `json:"fare_rupees"`
}

type scenarioSummary struct {
	Name   string          `json:"name"`
	Count  int             `json:"count"`
	Target []bookingTarget `json:"target"`
}

type prepSummary struct {
	PreparedAt string            `json:"prepared_at"`
	BaseURL    string            `json:"base_url"`
	UserPrefix string            `json:"user_prefix"`
	Password   string            `json:"password"`
	Counts     map[string]int    `json:"counts"`
	Scenarios  []scenarioSummary `json:"scenarios"`
}

type tokenIssueResponse struct {
	Token string `json:"token"`
}

type walletAuthorizeResponse struct {
	Token string `json:"token"`
}

type beaconResponse struct {
	Beacon string `json:"beacon"`
}

type job struct {
	index int
	seed  bookingSeed
}

type result struct {
	index int
	seed  bookingSeed
	err   error
}

func main() {
	var (
		baseURL       = flag.String("base-url", "http://localhost:8080", "base URL for the live Tatkal app")
		adminKey      = flag.String("admin-key", strings.TrimSpace(os.Getenv("TATKAL_ADMIN_KEY")), "admin bearer key for setup endpoints")
		jwtSecret     = flag.String("jwt-secret", strings.TrimSpace(os.Getenv("JWT_SECRET")), "JWT signing key used by the live app")
		databaseURL   = flag.String("database-url", strings.TrimSpace(os.Getenv("DATABASE_URL")), "Postgres database URL")
		seedDir       = flag.String("seed-dir", filepath.Join("backend", "testdata", "trains-prod"), "directory of enriched train profiles")
		outDir        = flag.String("out-dir", filepath.Join("jmeter", "data"), "directory where CSV files will be written")
		userPrefix    = flag.String("user-prefix", defaultUserPrefix, "prefix for generated load-test users")
		passwordHash  = flag.String("password-hash", defaultPasswordHash, "bcrypt hash shared by generated load-test users")
		totalUsers    = flag.Int("users", 50000, "total users to prepare across all scenarios")
		stampedeUsers = flag.Int("stampede-users", 20000, "users in the same-train stampede scenario")
		nearbyUsers   = flag.Int("nearby-users", 15000, "users in the nearby-stations scenario")
		mixedUsers    = flag.Int("mixed-users", 15000, "users in the mixed-bookings scenario")
		workers       = flag.Int("workers", 48, "parallel setup workers for token/hold preparation")
		seedValue     = flag.Int64("seed", defaultSeed, "RNG seed for deterministic scenario generation")
		startDate     = flag.String("start-date", time.Now().AddDate(0, 0, 1).Format("2006-01-02"), "base journey date (YYYY-MM-DD)")
	)
	flag.Parse()

	if strings.TrimSpace(*adminKey) == "" {
		fail("TATKAL_ADMIN_KEY is required")
	}
	if strings.TrimSpace(*jwtSecret) == "" {
		fail("JWT_SECRET is required")
	}
	if strings.TrimSpace(*databaseURL) == "" {
		fail("DATABASE_URL is required")
	}
	if *totalUsers <= 0 {
		fail("-users must be positive")
	}
	if *stampedeUsers < 0 || *nearbyUsers < 0 || *mixedUsers < 0 {
		fail("scenario user counts must be non-negative")
	}
	if *stampedeUsers+*nearbyUsers+*mixedUsers != *totalUsers {
		fail("stampede-users + nearby-users + mixed-users must equal -users")
	}
	if *workers <= 0 {
		fail("-workers must be positive")
	}

	baseDay, err := time.Parse("2006-01-02", strings.TrimSpace(*startDate))
	if err != nil {
		failf("invalid start date: %v", err)
	}

	trains, err := inventory.LoadDir(*seedDir)
	if err != nil {
		failf("load train profiles: %v", err)
	}
	enriched := make([]inventory.TrainProfile, 0, len(trains))
	for _, train := range trains {
		if train.Enriched() {
			enriched = append(enriched, train)
		}
	}
	if len(enriched) == 0 {
		fail("no enriched train profiles found")
	}

	db, err := sql.Open("pgx", *databaseURL)
	if err != nil {
		failf("open database: %v", err)
	}
	defer db.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		failf("ping database: %v", err)
	}

	if err := ensureUsers(ctx, db, *userPrefix, *totalUsers, *passwordHash); err != nil {
		failf("ensure users: %v", err)
	}
	if err := ensureWallets(ctx, db, *userPrefix, *totalUsers, walletTopupPaise); err != nil {
		failf("ensure wallets: %v", err)
	}

	client := &http.Client{Timeout: 15 * time.Second}
	beacon, err := fetchBeacon(client, strings.TrimRight(*baseURL, "/"))
	if err != nil {
		failf("fetch beacon: %v", err)
	}

	rng := rand.New(rand.NewSource(*seedValue))
	stampedePlan, err := buildStampede(enriched, baseDay)
	if err != nil {
		failf("build stampede scenario: %v", err)
	}
	nearbyPlan, err := buildNearby(enriched, baseDay)
	if err != nil {
		failf("build nearby scenario: %v", err)
	}
	mixedPlans, err := buildMixed(enriched, baseDay, 8, rng)
	if err != nil {
		failf("build mixed scenario: %v", err)
	}

	layout := []struct {
		name  string
		count int
		make  func(i int, userID string) bookingSeed
	}{
		{
			name:  "stampede",
			count: *stampedeUsers,
			make: func(i int, userID string) bookingSeed {
				loginID := userID
				idem := fmt.Sprintf("%s-stampede-%05d", *userPrefix, i+1)
				return bookingSeed{
					Scenario:        "stampede",
					UserID:          userID,
					LoginID:         loginID,
					AccessToken:     issueAccessToken(*jwtSecret, userID, time.Now().UTC().Add(2*time.Hour), idem),
					TrainNumber:     stampedePlan.TrainNumber,
					ClassCode:       stampedePlan.ClassCode,
					OriginCode:      stampedePlan.OriginCode,
					DestinationCode: stampedePlan.DestinationCode,
					JourneyDate:     stampedePlan.JourneyDate,
					AmountPaise:     int64(stampedePlan.FareRupees * 100),
					IdempotencyKey:  idem,
				}
			},
		},
		{
			name:  "nearby",
			count: *nearbyUsers,
			make: func(i int, userID string) bookingSeed {
				loginID := userID
				target := nearbyPlan[i%len(nearbyPlan)]
				idem := fmt.Sprintf("%s-nearby-%05d", *userPrefix, i+1)
				return bookingSeed{
					Scenario:        "nearby",
					UserID:          userID,
					LoginID:         loginID,
					AccessToken:     issueAccessToken(*jwtSecret, userID, time.Now().UTC().Add(2*time.Hour), idem),
					TrainNumber:     target.TrainNumber,
					ClassCode:       target.ClassCode,
					OriginCode:      target.OriginCode,
					DestinationCode: target.DestinationCode,
					JourneyDate:     target.JourneyDate,
					AmountPaise:     int64(target.FareRupees * 100),
					IdempotencyKey:  idem,
				}
			},
		},
		{
			name:  "mixed",
			count: *mixedUsers,
			make: func(i int, userID string) bookingSeed {
				loginID := userID
				target := mixedPlans[i%len(mixedPlans)]
				idem := fmt.Sprintf("%s-mixed-%05d", *userPrefix, i+1)
				return bookingSeed{
					Scenario:        "mixed",
					UserID:          userID,
					LoginID:         loginID,
					AccessToken:     issueAccessToken(*jwtSecret, userID, time.Now().UTC().Add(2*time.Hour), idem),
					TrainNumber:     target.TrainNumber,
					ClassCode:       target.ClassCode,
					OriginCode:      target.OriginCode,
					DestinationCode: target.DestinationCode,
					JourneyDate:     target.JourneyDate,
					AmountPaise:     int64(target.FareRupees * 100),
					IdempotencyKey:  idem,
				}
			},
		},
	}

	seeds := make([]bookingSeed, 0, *totalUsers)
	nextUser := 1
	for _, scenario := range layout {
		for i := 0; i < scenario.count; i++ {
			userID := fmt.Sprintf("%s_%06d", *userPrefix, nextUser)
			seeds = append(seeds, scenario.make(i, userID))
			nextUser++
		}
	}

	prepared, err := prepareSeeds(client, strings.TrimRight(*baseURL, "/"), *adminKey, beacon, *workers, seeds)
	if err != nil {
		failf("prepare tokens: %v", err)
	}

	if err := os.MkdirAll(*outDir, 0o755); err != nil {
		failf("create output directory: %v", err)
	}

	if err := warmTargets(client, strings.TrimRight(*baseURL, "/"), prepared); err != nil {
		failf("warm targets: %v", err)
	}

	grouped := map[string][]bookingSeed{
		"stampede": make([]bookingSeed, 0, *stampedeUsers),
		"nearby":   make([]bookingSeed, 0, *nearbyUsers),
		"mixed":    make([]bookingSeed, 0, *mixedUsers),
	}
	for _, seed := range prepared {
		grouped[seed.Scenario] = append(grouped[seed.Scenario], seed)
	}
	for name, rows := range grouped {
		sort.Slice(rows, func(i, j int) bool { return rows[i].IdempotencyKey < rows[j].IdempotencyKey })
		if err := writeCSV(filepath.Join(*outDir, name+".csv"), rows); err != nil {
			failf("write %s.csv: %v", name, err)
		}
	}

	summary := prepSummary{
		PreparedAt: time.Now().UTC().Format(time.RFC3339),
		BaseURL:    strings.TrimRight(*baseURL, "/"),
		UserPrefix: *userPrefix,
		Password:   defaultPassword,
		Counts: map[string]int{
			"total":    *totalUsers,
			"stampede": *stampedeUsers,
			"nearby":   *nearbyUsers,
			"mixed":    *mixedUsers,
		},
		Scenarios: []scenarioSummary{
			{Name: "stampede", Count: *stampedeUsers, Target: []bookingTarget{stampedePlan}},
			{Name: "nearby", Count: *nearbyUsers, Target: nearbyPlan},
			{Name: "mixed", Count: *mixedUsers, Target: mixedPlans},
		},
	}
	if err := writeJSON(filepath.Join(*outDir, "summary.json"), summary); err != nil {
		failf("write summary: %v", err)
	}

	fmt.Printf("prepared %d booking rows in %s\n", *totalUsers, *outDir)
}

func ensureUsers(ctx context.Context, db *sql.DB, prefix string, count int, passwordHash string) error {
	basePhone := phoneBase(prefix)
	_, err := db.ExecContext(ctx, `
		INSERT INTO users (
			id, login_id, password_hash, password_updated_at, illustrative,
			email, phone, aadhaar_hash, kyc_status, consent_state, created_at
		)
		SELECT
			$1 || '_' || lpad(gs::text, 6, '0'),
			$1 || '_' || lpad(gs::text, 6, '0'),
			$2,
			NOW(),
			TRUE,
			$1 || '-' || lpad(gs::text, 6, '0') || '@platform10.invalid',
			'+91' || (($4::bigint + gs)::text),
			'not-collected',
			'verified',
			'granted',
			NOW()
		FROM generate_series(1, $3) AS gs
		ON CONFLICT (id) DO UPDATE SET
			login_id = EXCLUDED.login_id,
			password_hash = EXCLUDED.password_hash,
			password_updated_at = EXCLUDED.password_updated_at,
			illustrative = TRUE
	`, prefix, passwordHash, count, basePhone)
	return err
}

func ensureWallets(ctx context.Context, db *sql.DB, prefix string, count int, balancePaise int64) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, `
		INSERT INTO wallet_accounts (user_id, available_paise, held_paise, updated_at)
		SELECT
			$1 || '_' || lpad(gs::text, 6, '0'),
			$2,
			0,
			NOW()
		FROM generate_series(1, $3) AS gs
		ON CONFLICT (user_id) DO UPDATE SET
			available_paise = GREATEST(wallet_accounts.available_paise, EXCLUDED.available_paise),
			updated_at = NOW()
	`, prefix, balancePaise, count); err != nil {
		return err
	}

	if _, err := tx.ExecContext(ctx, `
		INSERT INTO wallet_ledger (id, user_id, entry_type, amount_paise, reference, status, created_at)
		SELECT
			'seed-topup-' || $1 || '-' || lpad(gs::text, 6, '0'),
			$1 || '_' || lpad(gs::text, 6, '0'),
			'topup',
			$2,
			'seed-topup-' || $1 || '-' || lpad(gs::text, 6, '0'),
			'completed',
			NOW()
		FROM generate_series(1, $3) AS gs
		ON CONFLICT (id) DO NOTHING
	`, prefix, balancePaise, count); err != nil {
		return err
	}

	return tx.Commit()
}

func fetchBeacon(client *http.Client, baseURL string) (string, error) {
	resp, err := client.Get(baseURL + "/window/beacon")
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		return "", fmt.Errorf("GET /window/beacon: %s: %s", resp.Status, strings.TrimSpace(string(raw)))
	}
	var out beaconResponse
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return "", err
	}
	if strings.TrimSpace(out.Beacon) == "" {
		return "", fmt.Errorf("GET /window/beacon returned empty beacon")
	}
	return out.Beacon, nil
}

func prepareSeeds(client *http.Client, baseURL, adminKey, beacon string, workers int, seeds []bookingSeed) ([]bookingSeed, error) {
	jobs := make(chan job)
	results := make(chan result, len(seeds))

	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for job := range jobs {
				seed := job.seed
				tokenValue, err := issueBookingToken(client, baseURL, adminKey, seed.UserID, seed.ClassCode)
				if err != nil {
					results <- result{index: job.index, err: err}
					continue
				}
				paymentToken, err := issuePaymentToken(client, baseURL, adminKey, seed.UserID, seed.AmountPaise, seed.IdempotencyKey)
				if err != nil {
					results <- result{index: job.index, err: err}
					continue
				}
				seed.BookingToken = tokenValue
				seed.PaymentToken = paymentToken
				seed.BeaconProof = beaconProof(beacon, tokenValue, seed.IdempotencyKey)
				results <- result{index: job.index, seed: seed}
			}
		}()
	}

	go func() {
		for i, seed := range seeds {
			jobs <- job{index: i, seed: seed}
		}
		close(jobs)
		wg.Wait()
		close(results)
	}()

	out := make([]bookingSeed, len(seeds))
	for res := range results {
		if res.err != nil {
			return nil, res.err
		}
		out[res.index] = res.seed
	}
	return out, nil
}

func issueBookingToken(client *http.Client, baseURL, adminKey, userID, classCode string) (string, error) {
	body := map[string]any{
		"subject":     userID,
		"class_code":  classCode,
		"entitlement": 1,
		"ttl_seconds": tokenTTLSeconds,
	}
	var out tokenIssueResponse
	if err := postJSON(client, baseURL+"/tokens/issue", adminKey, body, &out); err != nil {
		return "", err
	}
	if strings.TrimSpace(out.Token) == "" {
		return "", fmt.Errorf("POST /tokens/issue returned empty token for %s", userID)
	}
	return out.Token, nil
}

func issuePaymentToken(client *http.Client, baseURL, adminKey, userID string, amountPaise int64, idempotencyKey string) (string, error) {
	body := map[string]any{
		"user_id":         userID,
		"amount_paise":    amountPaise,
		"ttl_seconds":     tokenTTLSeconds,
		"idempotency_key": "wallet-" + idempotencyKey,
	}
	var out walletAuthorizeResponse
	if err := postJSON(client, baseURL+"/wallet/authorizations", adminKey, body, &out); err != nil {
		return "", err
	}
	if strings.TrimSpace(out.Token) == "" {
		return "", fmt.Errorf("POST /wallet/authorizations returned empty token for %s", userID)
	}
	return out.Token, nil
}

func postJSON(client *http.Client, url, adminKey string, body any, out any) error {
	raw, err := json.Marshal(body)
	if err != nil {
		return err
	}
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(raw))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+adminKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusCreated {
		payload, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		return fmt.Errorf("POST %s: %s: %s", url, resp.Status, strings.TrimSpace(string(payload)))
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

func buildStampede(trains []inventory.TrainProfile, baseDay time.Time) (bookingTarget, error) {
	type candidate struct {
		target bookingTarget
		berths int
		stops  int
	}
	var best candidate
	for _, train := range trains {
		for _, class := range train.Classes {
			berths, err := train.BerthCount(class.Code)
			if err != nil {
				continue
			}
			target := bookingTarget{
				TrainNumber:     train.Number,
				TrainName:       train.Name,
				ClassCode:       class.Code,
				OriginCode:      train.FromCode,
				DestinationCode: train.ToCode,
				JourneyDate:     nextRunDate(train, baseDay).Format("2006-01-02"),
				FareRupees:      class.Fare,
			}
			if berths > best.berths || (berths == best.berths && len(train.Stops) > best.stops) {
				best = candidate{target: target, berths: berths, stops: len(train.Stops)}
			}
		}
	}
	if best.berths == 0 {
		return bookingTarget{}, fmt.Errorf("no stampede candidate found")
	}
	return best.target, nil
}

func buildNearby(trains []inventory.TrainProfile, baseDay time.Time) ([]bookingTarget, error) {
	var chosen inventory.TrainProfile
	var classCode string
	bestStops := 0
	bestBerths := 0
	for _, train := range trains {
		if len(train.Stops) < 8 {
			continue
		}
		for _, class := range train.Classes {
			berths, err := train.BerthCount(class.Code)
			if err != nil {
				continue
			}
			if len(train.Stops) > bestStops || (len(train.Stops) == bestStops && berths > bestBerths) {
				chosen = train
				classCode = class.Code
				bestStops = len(train.Stops)
				bestBerths = berths
			}
		}
	}
	if classCode == "" {
		return nil, fmt.Errorf("no nearby-stations candidate found")
	}
	class := classByCode(chosen, classCode)
	date := nextRunDate(chosen, baseDay).Format("2006-01-02")
	base := len(chosen.Stops) / 3
	if base < 1 {
		base = 1
	}
	maxIndex := len(chosen.Stops) - 1
	pairs := [][2]int{
		{base, min(base+2, maxIndex)},
		{base + 1, min(base+3, maxIndex)},
		{base + 2, min(base+4, maxIndex)},
		{base, min(base+3, maxIndex)},
		{base + 3, min(base+5, maxIndex)},
	}
	out := make([]bookingTarget, 0, len(pairs))
	seen := make(map[string]struct{}, len(pairs))
	for _, pair := range pairs {
		if pair[0] >= pair[1] || pair[1] > maxIndex {
			continue
		}
		target := bookingTarget{
			TrainNumber:     chosen.Number,
			TrainName:       chosen.Name,
			ClassCode:       classCode,
			OriginCode:      chosen.Stops[pair[0]].Code,
			DestinationCode: chosen.Stops[pair[1]].Code,
			JourneyDate:     date,
			FareRupees:      class.Fare,
		}
		key := target.OriginCode + "|" + target.DestinationCode
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, target)
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("no nearby-stations targets found")
	}
	return out, nil
}

func buildMixed(trains []inventory.TrainProfile, baseDay time.Time, limit int, rng *rand.Rand) ([]bookingTarget, error) {
	type candidate struct {
		train  inventory.TrainProfile
		class  inventory.Class
		berths int
	}
	candidates := make([]candidate, 0, len(trains))
	for _, train := range trains {
		if len(train.Stops) < 5 {
			continue
		}
		for _, class := range train.Classes {
			berths, err := train.BerthCount(class.Code)
			if err != nil {
				continue
			}
			candidates = append(candidates, candidate{train: train, class: class, berths: berths})
		}
	}
	sort.Slice(candidates, func(i, j int) bool { return candidates[i].berths > candidates[j].berths })
	if limit > len(candidates) {
		limit = len(candidates)
	}
	if limit == 0 {
		return nil, fmt.Errorf("no mixed candidates found")
	}

	out := make([]bookingTarget, 0, limit)
	for _, candidate := range candidates[:limit] {
		origin := 0
		destination := 0
		for attempts := 0; attempts < 16; attempts++ {
			origin = rng.Intn(len(candidate.train.Stops) - 2)
			span := 2 + rng.Intn(min(6, len(candidate.train.Stops)-origin-1))
			destination = origin + span
			if destination < len(candidate.train.Stops) {
				break
			}
		}
		if destination >= len(candidate.train.Stops) {
			destination = len(candidate.train.Stops) - 1
		}
		out = append(out, bookingTarget{
			TrainNumber:     candidate.train.Number,
			TrainName:       candidate.train.Name,
			ClassCode:       candidate.class.Code,
			OriginCode:      candidate.train.Stops[origin].Code,
			DestinationCode: candidate.train.Stops[destination].Code,
			JourneyDate:     nextRunDate(candidate.train, baseDay).Format("2006-01-02"),
			FareRupees:      candidate.class.Fare,
		})
	}
	return out, nil
}

func issueAccessToken(secret, userID string, expiresAt time.Time, jtiSuffix string) string {
	tokenValue := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"sub": userID,
		"iat": time.Now().UTC().Unix(),
		"exp": expiresAt.Unix(),
		"jti": userID + "-" + jtiSuffix,
	})
	signed, err := tokenValue.SignedString([]byte(secret))
	if err != nil {
		panic(err)
	}
	return signed
}

func beaconProof(beacon, bookingToken, idempotencyKey string) string {
	raw := beacon + "\x00" + bookingToken + "\x00" + idempotencyKey
	return sha256String(raw)
}

func sha256String(value string) string {
	sum := sha256.Sum256([]byte(value))
	return fmt.Sprintf("%x", sum[:])
}

func nextRunDate(train inventory.TrainProfile, baseDay time.Time) time.Time {
	for offset := 0; offset < 14; offset++ {
		candidate := baseDay.AddDate(0, 0, offset)
		if runsOn(train, candidate.Weekday()) {
			return candidate
		}
	}
	return baseDay
}

func runsOn(train inventory.TrainProfile, weekday time.Weekday) bool {
	for _, day := range train.RunsOn {
		if day == int(weekday) {
			return true
		}
	}
	return false
}

func classByCode(train inventory.TrainProfile, code string) inventory.Class {
	for _, class := range train.Classes {
		if strings.EqualFold(class.Code, code) {
			return class
		}
	}
	return inventory.Class{}
}

func writeCSV(path string, rows []bookingSeed) error {
	file, err := os.Create(path)
	if err != nil {
		return err
	}
	defer file.Close()

	writer := csv.NewWriter(file)
	header := []string{
		"scenario",
		"user_id",
		"login_id",
		"access_token",
		"train_number",
		"class_code",
		"origin_code",
		"destination_code",
		"journey_date",
		"amount_paise",
		"idempotency_key",
		"booking_token",
		"payment_token",
		"beacon_proof",
	}
	if err := writer.Write(header); err != nil {
		return err
	}
	for _, row := range rows {
		record := []string{
			row.Scenario,
			row.UserID,
			row.LoginID,
			row.AccessToken,
			row.TrainNumber,
			row.ClassCode,
			row.OriginCode,
			row.DestinationCode,
			row.JourneyDate,
			fmt.Sprintf("%d", row.AmountPaise),
			row.IdempotencyKey,
			row.BookingToken,
			row.PaymentToken,
			row.BeaconProof,
		}
		if err := writer.Write(record); err != nil {
			return err
		}
	}
	writer.Flush()
	return writer.Error()
}

func writeJSON(path string, value any) error {
	raw, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, append(raw, '\n'), 0o644)
}

func phoneBase(prefix string) int64 {
	hasher := fnv.New32a()
	_, _ = hasher.Write([]byte(prefix))
	return 6_000_000_000 + int64(hasher.Sum32()%350_000_000)
}

func warmTargets(client *http.Client, baseURL string, rows []bookingSeed) error {
	seen := make(map[string]struct{})
	for _, row := range rows {
		key := strings.Join([]string{
			row.TrainNumber,
			row.ClassCode,
			row.OriginCode,
			row.DestinationCode,
			row.JourneyDate,
		}, "|")
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}

		req, err := http.NewRequest(http.MethodGet, baseURL+"/availability", nil)
		if err != nil {
			return err
		}
		query := req.URL.Query()
		query.Set("train_number", row.TrainNumber)
		query.Set("class_code", row.ClassCode)
		query.Set("origin_code", row.OriginCode)
		query.Set("destination_code", row.DestinationCode)
		query.Set("journey_date", row.JourneyDate)
		req.URL.RawQuery = query.Encode()

		resp, err := client.Do(req)
		if err != nil {
			return err
		}
		_, _ = io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			return fmt.Errorf("warm %s: unexpected %s", key, resp.Status)
		}
	}
	return nil
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func fail(message string) {
	fmt.Fprintln(os.Stderr, message)
	os.Exit(1)
}

func failf(format string, args ...any) {
	fail(fmt.Sprintf(format, args...))
}
