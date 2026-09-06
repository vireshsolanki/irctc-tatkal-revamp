// Command loadgen drives a Tatkal-shaped concurrency test against the gateway.
//
// It models the real thing rather than a flat benchmark: many users, from many
// booking offices, arriving in one burst, competing for overlapping legs on the
// same trains. That mix is what exercises the leg-overlap invariant — a uniform
// end-to-end load would never collide.
//
// Output is a single JSON document designed to be graphed directly by the
// showcase app: summary, latency percentiles, a time series, a failure
// breakdown, and per-office / per-train cuts.
//
//	go run ./cmd/loadgen -url http://localhost:8080 -users 20000 -trains testdata/trains-real
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"math/rand"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"
)

// Booking offices stand in for the PRS counter zones a request can originate
// from. Real Tatkal load is not one uniform population — different zones have
// very different demand, and we want the fairness cut to show that.
var offices = []string{
	"NR-NDLS", "NR-LKO", "WR-BCT", "WR-ADI", "CR-CSMT", "CR-PUNE",
	"SR-MAS", "SR-SBC", "ER-HWH", "ER-SDAH", "NCR-CNB", "SCR-SC",
	"NER-GKP", "SER-TATA", "ECR-PNBE", "NWR-JP",
}

type trainProfile struct {
	Number string `json:"number"`
	Name   string `json:"name"`
	Zone   string `json:"zone"`
	Stops  []struct {
		Code string `json:"code"`
	} `json:"stops"`
	Classes []struct {
		Code string `json:"code"`
	} `json:"classes"`
}

type armResponse struct {
	Token         string `json:"token"`
	Beacon        string `json:"beacon"`
	Entitlement   int    `json:"entitlement"`
	QueuePosition int    `json:"queuePosition"`
}

type passenger struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Age  int    `json:"age"`
	Type string `json:"type"`
}

// record is one virtual user's full journey through the system.
type record struct {
	User     int    `json:"user"`
	Office   string `json:"office"`
	Train    string `json:"train"`
	Class    string `json:"class"`
	From     string `json:"from"`
	To       string `json:"to"`
	Legs     int    `json:"legs"`
	QueuePos int    `json:"queuePos"`
	StartMS  int64  `json:"startMs"` // offset from burst start
	ArmMS    int64  `json:"armMs"`
	BookMS   int64  `json:"bookMs"`
	TotalMS  int64  `json:"totalMs"`
	Status   int    `json:"status"`
	Outcome  string `json:"outcome"`
	PNR      string `json:"pnr,omitempty"`
	Detail   string `json:"detail,omitempty"`

	// DupAttempts is populated only for users selected by -dup-key-fraction.
	// It holds every concurrent resend of the identical booking request (same
	// token, proof, idempotencyKey) — the retry-storm / double-tapped-submit
	// simulation for requirement #1 (idempotency). A correct engine returns
	// the same PNR from every successful attempt and creates exactly one
	// booking; summarise() checks that invariant across every entry here.
	DupAttempts []dupAttempt `json:"dupAttempts,omitempty"`
}

// dupAttempt is one concurrent resend of an already-issued booking request.
type dupAttempt struct {
	Status  int    `json:"status"`
	Outcome string `json:"outcome"`
	PNR     string `json:"pnr,omitempty"`
}

func main() {
	var (
		url            = flag.String("url", "http://localhost:8080", "gateway base URL")
		users          = flag.Int("users", 20000, "virtual users in the burst")
		trainsDir      = flag.String("trains", "testdata/trains-real", "train profile directory")
		date           = flag.String("date", "", "journey date YYYY-MM-DD (default: tomorrow)")
		rampMS         = flag.Int("ramp-ms", 1000, "spread arrivals over this window; 0 = all at once")
		trainPool      = flag.Int("train-pool", 40, "how many trains the load is concentrated on")
		concurrency    = flag.Int("concurrency", 4000, "simultaneous in-flight users; 0 = one goroutine per user")
		out            = flag.String("out", "reports/loadtest.json", "output JSON path")
		timeout        = flag.Duration("timeout", 30*time.Second, "per-request timeout")
		seed           = flag.Int64("seed", 42, "RNG seed; fixed so runs are reproducible")
		dupKeyFraction = flag.Float64("dup-key-fraction", 0, "fraction [0,1] of users who fire concurrent duplicate /api/book requests with the SAME idempotency key, simulating a retry storm / double-tapped submit — requirement #1 (idempotency)")
		dupRetries     = flag.Int("dup-retries", 3, "how many concurrent identical requests a duplicating user sends (including the original)")
	)
	flag.Parse()

	if *date == "" {
		*date = time.Now().AddDate(0, 0, 1).Format("2006-01-02")
	}

	profiles, err := loadTrains(*trainsDir, *trainPool)
	if err != nil {
		log.Fatalf("load trains: %v", err)
	}
	log.Printf("loaded %d trains, %d users, date %s, ramp %dms", len(profiles), *users, *date, *rampMS)

	// One shared transport. Without raising the per-host connection ceiling the
	// client itself becomes the bottleneck and we would be measuring our own
	// queueing rather than the server's.
	client := &http.Client{
		Timeout: *timeout,
		Transport: &http.Transport{
			MaxIdleConns:        *concurrency + 256,
			MaxIdleConnsPerHost: *concurrency + 256,
			MaxConnsPerHost:     0, // unlimited; we want the server to push back, not us
			IdleConnTimeout:     90 * time.Second,
			DisableCompression:  true,
		},
	}

	// Logical users are decoupled from simultaneous connections. Real Tatkal has
	// tens of thousands of users but they do not each hold a socket open for the
	// whole window — they arrive, act, and leave. Modelling it as one goroutine
	// per user exhausts the client's ephemeral ports long before the server is
	// stressed, so we would be measuring our own socket budget instead.
	workers := *concurrency
	if workers <= 0 || workers > *users {
		workers = *users
	}
	log.Printf("driving %d logical users through %d concurrent connections", *users, workers)

	records := make([]record, *users)
	queue := make(chan int, workers*2)
	var wg sync.WaitGroup
	start := time.Now()

	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for idx := range queue {
				rng := rand.New(rand.NewSource(*seed + int64(idx)))
				duplicate := rng.Float64() < *dupKeyFraction
				records[idx] = runUser(client, *url, idx, *date, profiles, rng, start, duplicate, *dupRetries)
			}
		}()
	}

	// Feed the queue across the ramp so arrivals have a burst shape rather than
	// all unblocking on one scheduler tick.
	go func() {
		defer close(queue)
		gap := time.Duration(0)
		if *rampMS > 0 && *users > 0 {
			gap = time.Duration(*rampMS) * time.Millisecond / time.Duration(*users)
		}
		for i := 0; i < *users; i++ {
			queue <- i
			if gap > 0 {
				time.Sleep(gap)
			}
		}
	}()

	wg.Wait()
	elapsed := time.Since(start)

	report := summarise(records, elapsed, *users, *date, len(profiles), *rampMS)
	if err := write(*out, report); err != nil {
		log.Fatalf("write report: %v", err)
	}
	printSummary(report)
	log.Printf("report written to %s", *out)
}

// runUser performs one arm + one book, timing each leg separately so we can see
// whether latency is spent on admission or on allocation. When duplicate is
// true, the book request is fired dupRetries times concurrently with an
// identical body (same token, proof, idempotencyKey) instead of once — the
// retry-storm simulation for requirement #1.
func runUser(client *http.Client, base string, idx int, date string, profiles []trainProfile, rng *rand.Rand, burstStart time.Time, duplicate bool, dupRetries int) record {
	p := profiles[rng.Intn(len(profiles))]
	office := offices[rng.Intn(len(offices))]

	// A random contiguous sub-journey. Short hops and end-to-end runs compete
	// for the same berths, which is exactly the overlap the invariant guards.
	from := rng.Intn(len(p.Stops) - 1)
	maxSpan := len(p.Stops) - from - 1
	span := 1 + rng.Intn(maxSpan)
	to := from + span

	class := p.Classes[rng.Intn(len(p.Classes))].Code

	rec := record{
		User: idx, Office: office, Train: p.Number, Class: class,
		From: p.Stops[from].Code, To: p.Stops[to].Code, Legs: span,
		StartMS: time.Since(burstStart).Milliseconds(),
	}

	// ---- arm ----
	t0 := time.Now()
	armBody, status, err := post(client, base+"/api/arm", map[string]any{
		"trainId": p.Number, "classCode": class, "date": date,
	})
	rec.ArmMS = time.Since(t0).Milliseconds()
	if err != nil {
		rec.Outcome, rec.Detail = "transport_error", err.Error()
		rec.TotalMS = rec.ArmMS
		return rec
	}
	if status != http.StatusCreated {
		rec.Status, rec.Outcome, rec.Detail = status, classify(status, armBody), trim(armBody)
		rec.TotalMS = rec.ArmMS
		return rec
	}
	var arm armResponse
	if err := json.Unmarshal(armBody, &arm); err != nil {
		rec.Outcome, rec.Detail = "bad_arm_response", err.Error()
		return rec
	}
	rec.QueuePos = arm.QueuePosition

	// ---- book ----
	key := fmt.Sprintf("load-%d-%d", burstStart.UnixNano(), idx)
	body := map[string]any{
		"trainId": p.Number, "classCode": class, "date": date,
		"passengers":       []passenger{{ID: fmt.Sprintf("p%d", idx), Name: fmt.Sprintf("User %d", idx), Age: 20 + rng.Intn(50), Type: "Adult"}},
		"paymentMethodId":  "wallet-primary",
		"farePerPassenger": 500 + rng.Intn(1500),
		"token":            arm.Token,
		"proof":            proof(arm.Beacon, arm.Token, key),
		"idempotencyKey":   key,
	}

	if !duplicate {
		t1 := time.Now()
		bookBody, status, err := post(client, base+"/api/book", body)
		rec.BookMS = time.Since(t1).Milliseconds()
		rec.TotalMS = rec.ArmMS + rec.BookMS
		if err != nil {
			rec.Outcome, rec.Detail = "transport_error", err.Error()
			return rec
		}
		rec.Status, rec.Outcome, rec.PNR, rec.Detail = decodeBookResult(status, bookBody)
		return rec
	}

	// Duplicating: fire dupRetries identical requests concurrently — same
	// token, proof, idempotencyKey — exactly what a double-tapped submit or a
	// client-side retry-after-timeout looks like on the wire. A correct engine
	// returns the same PNR from every successful attempt.
	if dupRetries < 2 {
		dupRetries = 2
	}
	attempts := make([]dupAttempt, dupRetries)
	var dupWG sync.WaitGroup
	t1 := time.Now()
	for i := 0; i < dupRetries; i++ {
		dupWG.Add(1)
		go func(i int) {
			defer dupWG.Done()
			bookBody, status, err := post(client, base+"/api/book", body)
			if err != nil {
				attempts[i] = dupAttempt{Outcome: "transport_error"}
				return
			}
			s, outcome, pnr, _ := decodeBookResult(status, bookBody)
			attempts[i] = dupAttempt{Status: s, Outcome: outcome, PNR: pnr}
		}(i)
	}
	dupWG.Wait()
	rec.BookMS = time.Since(t1).Milliseconds()
	rec.TotalMS = rec.ArmMS + rec.BookMS
	rec.DupAttempts = attempts

	// Primary outcome mirrors whichever attempt actually won, so this record
	// still rolls up into the ordinary confirmed/waitlisted/failed counts.
	for _, a := range attempts {
		if a.Outcome == "confirmed" || a.Outcome == "waitlisted" {
			rec.Status, rec.Outcome, rec.PNR = a.Status, a.Outcome, a.PNR
			return rec
		}
	}
	rec.Status, rec.Outcome = attempts[0].Status, attempts[0].Outcome
	return rec
}

// decodeBookResult classifies one /api/book response into (status, outcome,
// pnr, detail). Shared by the single-shot and duplicate-retry paths so both
// are scored identically.
func decodeBookResult(status int, body []byte) (int, string, string, string) {
	switch status {
	case http.StatusCreated, http.StatusAccepted:
		var res struct {
			PNR    string `json:"pnr"`
			Status string `json:"status"`
		}
		_ = json.Unmarshal(body, &res)
		if res.Status == "waitlisted" {
			return status, "waitlisted", res.PNR, ""
		}
		return status, "confirmed", res.PNR, ""
	default:
		return status, classify(status, body), "", trim(body)
	}
}

// classify maps a response onto a failure family. These are the buckets the
// showcase app graphs, so they are deliberately about *cause*, not status code.
func classify(status int, body []byte) string {
	s := string(body)
	switch {
	case status == http.StatusConflict && contains(s, "taken at confirm time"):
		return "sold_out"
	case status == http.StatusConflict && contains(s, "has closed"):
		return "window_closed"
	case status == http.StatusConflict && contains(s, "not open"):
		return "window_not_open"
	case status == http.StatusUnauthorized:
		return "token_rejected"
	case status == http.StatusTooManyRequests:
		return "rate_limited"
	case status == http.StatusServiceUnavailable:
		return "backpressure"
	case status >= 500:
		return "server_error"
	case status >= 400:
		return "client_error"
	}
	return fmt.Sprintf("http_%d", status)
}

func contains(s, sub string) bool { return bytes.Contains([]byte(s), []byte(sub)) }

func proof(beacon, tok, key string) string {
	sum := sha256.Sum256([]byte(beacon + "\x00" + tok + "\x00" + key))
	return hex.EncodeToString(sum[:])
}

func post(client *http.Client, url string, body any) ([]byte, int, error) {
	buf, _ := json.Marshal(body)
	resp, err := client.Post(url, "application/json", bytes.NewReader(buf))
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 1<<16))
	return data, resp.StatusCode, err
}

func trim(b []byte) string {
	s := string(b)
	if len(s) > 160 {
		return s[:160]
	}
	return s
}

func loadTrains(dir string, pool int) ([]trainProfile, error) {
	paths, err := filepath.Glob(filepath.Join(dir, "*.json"))
	if err != nil || len(paths) == 0 {
		return nil, fmt.Errorf("no train profiles in %s", dir)
	}
	sort.Strings(paths)
	if pool > 0 && pool < len(paths) {
		// Concentrating load on a subset is deliberate: contention is the point.
		step := len(paths) / pool
		picked := make([]string, 0, pool)
		for i := 0; i < pool; i++ {
			picked = append(picked, paths[i*step])
		}
		paths = picked
	}
	out := make([]trainProfile, 0, len(paths))
	for _, p := range paths {
		raw, err := os.ReadFile(p)
		if err != nil {
			continue
		}
		var t trainProfile
		if err := json.Unmarshal(raw, &t); err != nil || len(t.Stops) < 2 || len(t.Classes) == 0 {
			continue
		}
		out = append(out, t)
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("no usable train profiles in %s", dir)
	}
	return out, nil
}
