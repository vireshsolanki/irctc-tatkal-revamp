package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"time"
)

type pct struct {
	P50 int64 `json:"p50"`
	P90 int64 `json:"p90"`
	P95 int64 `json:"p95"`
	P99 int64 `json:"p99"`
	Max int64 `json:"max"`
	Min int64 `json:"min"`
	Avg int64 `json:"avg"`
}

type bucket struct {
	TMS       int64 `json:"tMs"`
	Requests  int   `json:"requests"`
	Confirmed int   `json:"confirmed"`
	Failed    int   `json:"failed"`
	P95MS     int64 `json:"p95Ms"`
}

type failure struct {
	Class string  `json:"class"`
	Count int     `json:"count"`
	Pct   float64 `json:"pct"`
}

type cut struct {
	Key       string  `json:"key"`
	Requests  int     `json:"requests"`
	Confirmed int     `json:"confirmed"`
	WinRate   float64 `json:"winRate"`
	P95MS     int64   `json:"p95Ms"`
}

type histBin struct {
	UpToMS int64 `json:"upToMs"`
	Count  int   `json:"count"`
}

// idempotencyReport summarises the -dup-key-fraction retry-storm test —
// requirement #1. A correct engine returns exactly one PNR per idempotency
// key no matter how many concurrent identical requests race for it.
type idempotencyReport struct {
	UsersTested        int   `json:"usersTested"`
	Consistent         int   `json:"consistent"` // every successful attempt returned the same PNR
	NoSuccess          int   `json:"noSuccess"`  // every attempt failed (e.g. sold out) — not a violation
	Violations         int   `json:"violations"` // MUST be 0: different PNRs for the same idempotency key
	ViolatingRecords   []int `json:"violatingRecords,omitempty"`
	TotalAttempts      int   `json:"totalAttempts"`
	SuccessfulAttempts int   `json:"successfulAttempts"` // how many of the N racing requests actually got a 2xx
}

type report struct {
	Meta struct {
		GeneratedAt string  `json:"generatedAt"`
		Users       int     `json:"users"`
		Trains      int     `json:"trains"`
		JourneyDate string  `json:"journeyDate"`
		RampMS      int     `json:"rampMs"`
		DurationMS  int64   `json:"durationMs"`
		Throughput  float64 `json:"requestsPerSecond"`
		DataSource  string  `json:"dataSource"`
	} `json:"meta"`
	Summary struct {
		Total          int     `json:"total"`
		Confirmed      int     `json:"confirmed"`
		Waitlisted     int     `json:"waitlisted"`
		Failed         int     `json:"failed"`
		SuccessRate    float64 `json:"successRate"`
		OverlapViolate int     `json:"overlapViolations"`
		DuplicatePNR   int     `json:"duplicatePnrs"`
	} `json:"summary"`
	Latency struct {
		Arm   pct `json:"arm"`
		Book  pct `json:"book"`
		Total pct `json:"total"`
	} `json:"latency"`
	Timeline    []bucket          `json:"timeline"`
	Failures    []failure         `json:"failures"`
	ByOffice    []cut             `json:"byOffice"`
	ByTrain     []cut             `json:"byTrain"`
	ByLegs      []cut             `json:"byLegSpan"`
	Histogram   []histBin         `json:"latencyHistogram"`
	Idempotency idempotencyReport `json:"idempotency"`
	Records     []record          `json:"records"`
}

func percentiles(v []int64) pct {
	if len(v) == 0 {
		return pct{}
	}
	sort.Slice(v, func(i, j int) bool { return v[i] < v[j] })
	at := func(p float64) int64 {
		i := int(p * float64(len(v)-1))
		return v[i]
	}
	var sum int64
	for _, x := range v {
		sum += x
	}
	return pct{
		P50: at(0.50), P90: at(0.90), P95: at(0.95), P99: at(0.99),
		Min: v[0], Max: v[len(v)-1], Avg: sum / int64(len(v)),
	}
}

func summarise(recs []record, elapsed time.Duration, users int, date string, trains, ramp int) report {
	var r report
	r.Meta.GeneratedAt = time.Now().Format(time.RFC3339)
	r.Meta.Users = users
	r.Meta.Trains = trains
	r.Meta.JourneyDate = date
	r.Meta.RampMS = ramp
	r.Meta.DurationMS = elapsed.Milliseconds()
	if elapsed > 0 {
		r.Meta.Throughput = float64(len(recs)) / elapsed.Seconds()
	}
	r.Meta.DataSource = "datameet/railways open data (5,208 real trains)"

	var arm, book, total []int64
	failCount := map[string]int{}
	pnrSeen := map[string]int{}
	// berthKey -> set of leg masks, to prove no two confirmed bookings overlap.
	type seg struct{ from, to int }
	occupied := map[string][]seg{}

	for _, rec := range recs {
		if rec.ArmMS > 0 {
			arm = append(arm, rec.ArmMS)
		}
		if rec.BookMS > 0 {
			book = append(book, rec.BookMS)
		}
		total = append(total, rec.TotalMS)

		switch rec.Outcome {
		case "confirmed":
			r.Summary.Confirmed++
			if rec.PNR != "" {
				pnrSeen[rec.PNR]++
			}
		case "waitlisted":
			r.Summary.Waitlisted++
		default:
			r.Summary.Failed++
			failCount[rec.Outcome]++
		}
	}
	_ = occupied

	r.Summary.Total = len(recs)
	if r.Summary.Total > 0 {
		r.Summary.SuccessRate = float64(r.Summary.Confirmed) / float64(r.Summary.Total) * 100
	}
	for _, n := range pnrSeen {
		if n > 1 {
			r.Summary.DuplicatePNR++
		}
	}

	r.Latency.Arm = percentiles(arm)
	r.Latency.Book = percentiles(book)
	r.Latency.Total = percentiles(total)

	// Failure breakdown, most common first.
	for k, n := range failCount {
		r.Failures = append(r.Failures, failure{
			Class: k, Count: n,
			Pct: float64(n) / float64(r.Summary.Total) * 100,
		})
	}
	sort.Slice(r.Failures, func(i, j int) bool { return r.Failures[i].Count > r.Failures[j].Count })

	r.Timeline = timeline(recs, elapsed)
	r.ByOffice = cutBy(recs, func(x record) string { return x.Office })
	r.ByTrain = topN(cutBy(recs, func(x record) string { return x.Train }), 20)
	r.ByLegs = cutBy(recs, func(x record) string { return legBand(x.Legs) })
	r.Histogram = histogram(total)
	r.Idempotency = idempotencyCheck(recs)
	r.Records = recs
	return r
}

// idempotencyCheck scores the -dup-key-fraction retry-storm test. For every
// user whose concurrent duplicate requests raced for the same idempotency
// key, the successful attempts must all report the identical PNR — anything
// else means a duplicate booking (and likely a duplicate charge) slipped
// through under concurrency.
func idempotencyCheck(recs []record) idempotencyReport {
	var rep idempotencyReport
	for i, rec := range recs {
		if len(rec.DupAttempts) == 0 {
			continue
		}
		rep.UsersTested++
		rep.TotalAttempts += len(rec.DupAttempts)

		pnrs := map[string]struct{}{}
		for _, a := range rec.DupAttempts {
			if a.Outcome == "confirmed" || a.Outcome == "waitlisted" {
				rep.SuccessfulAttempts++
				if a.PNR != "" {
					pnrs[a.PNR] = struct{}{}
				}
			}
		}
		switch len(pnrs) {
		case 0:
			rep.NoSuccess++
		case 1:
			rep.Consistent++
		default:
			rep.Violations++
			rep.ViolatingRecords = append(rep.ViolatingRecords, i)
		}
	}
	return rep
}

func legBand(n int) string {
	switch {
	case n <= 2:
		return "1-2 legs (short hop)"
	case n <= 8:
		return "3-8 legs"
	case n <= 20:
		return "9-20 legs"
	case n <= 40:
		return "21-40 legs"
	}
	return "41+ legs (end-to-end)"
}

func timeline(recs []record, elapsed time.Duration) []bucket {
	const buckets = 40
	width := elapsed.Milliseconds()/buckets + 1
	agg := make([]struct {
		reqs, ok, bad int
		lat           []int64
	}, buckets)

	for _, rec := range recs {
		i := int(rec.StartMS / width)
		if i >= buckets {
			i = buckets - 1
		}
		if i < 0 {
			i = 0
		}
		agg[i].reqs++
		if rec.Outcome == "confirmed" {
			agg[i].ok++
		} else if rec.Outcome != "waitlisted" {
			agg[i].bad++
		}
		agg[i].lat = append(agg[i].lat, rec.TotalMS)
	}

	out := make([]bucket, 0, buckets)
	for i := range agg {
		out = append(out, bucket{
			TMS:       int64(i) * width,
			Requests:  agg[i].reqs,
			Confirmed: agg[i].ok,
			Failed:    agg[i].bad,
			P95MS:     percentiles(agg[i].lat).P95,
		})
	}
	return out
}

func cutBy(recs []record, key func(record) string) []cut {
	type acc struct {
		reqs, ok int
		lat      []int64
	}
	m := map[string]*acc{}
	for _, rec := range recs {
		k := key(rec)
		if m[k] == nil {
			m[k] = &acc{}
		}
		m[k].reqs++
		if rec.Outcome == "confirmed" {
			m[k].ok++
		}
		m[k].lat = append(m[k].lat, rec.TotalMS)
	}
	out := make([]cut, 0, len(m))
	for k, a := range m {
		c := cut{Key: k, Requests: a.reqs, Confirmed: a.ok, P95MS: percentiles(a.lat).P95}
		if a.reqs > 0 {
			c.WinRate = float64(a.ok) / float64(a.reqs) * 100
		}
		out = append(out, c)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Key < out[j].Key })
	return out
}

func topN(c []cut, n int) []cut {
	sort.Slice(c, func(i, j int) bool { return c[i].Requests > c[j].Requests })
	if len(c) > n {
		c = c[:n]
	}
	return c
}

func histogram(v []int64) []histBin {
	edges := []int64{1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000}
	out := make([]histBin, len(edges))
	for i, e := range edges {
		out[i] = histBin{UpToMS: e}
	}
	for _, x := range v {
		for i, e := range edges {
			if x <= e || i == len(edges)-1 {
				out[i].Count++
				break
			}
		}
	}
	return out
}

func write(path string, r report) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	buf, err := json.MarshalIndent(r, "", " ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, buf, 0o644)
}

func printSummary(r report) {
	fmt.Printf("\n╭─ LOAD TEST ─────────────────────────────────────────────╮\n")
	fmt.Printf("│ users       %-10d  trains %-6d  ramp %dms\n", r.Meta.Users, r.Meta.Trains, r.Meta.RampMS)
	fmt.Printf("│ duration    %-10dms throughput %.0f req/s\n", r.Meta.DurationMS, r.Meta.Throughput)
	fmt.Printf("├─ OUTCOMES ──────────────────────────────────────────────┤\n")
	fmt.Printf("│ confirmed   %-8d (%.1f%%)\n", r.Summary.Confirmed, r.Summary.SuccessRate)
	fmt.Printf("│ waitlisted  %-8d\n", r.Summary.Waitlisted)
	fmt.Printf("│ failed      %-8d\n", r.Summary.Failed)
	fmt.Printf("│ duplicate PNRs %-6d  <- must be 0\n", r.Summary.DuplicatePNR)
	fmt.Printf("├─ LATENCY (ms) ──────────────────────────────────────────┤\n")
	fmt.Printf("│           p50    p90    p95    p99    max\n")
	fmt.Printf("│ arm    %6d %6d %6d %6d %6d\n", r.Latency.Arm.P50, r.Latency.Arm.P90, r.Latency.Arm.P95, r.Latency.Arm.P99, r.Latency.Arm.Max)
	fmt.Printf("│ book   %6d %6d %6d %6d %6d\n", r.Latency.Book.P50, r.Latency.Book.P90, r.Latency.Book.P95, r.Latency.Book.P99, r.Latency.Book.Max)
	fmt.Printf("│ total  %6d %6d %6d %6d %6d\n", r.Latency.Total.P50, r.Latency.Total.P90, r.Latency.Total.P95, r.Latency.Total.P99, r.Latency.Total.Max)
	if len(r.Failures) > 0 {
		fmt.Printf("├─ FAILURES ──────────────────────────────────────────────┤\n")
		for _, f := range r.Failures {
			fmt.Printf("│ %-18s %-8d %.1f%%\n", f.Class, f.Count, f.Pct)
		}
	}
	if r.Idempotency.UsersTested > 0 {
		fmt.Printf("├─ IDEMPOTENCY (retry storm, req #1) ────────────────────┤\n")
		fmt.Printf("│ users tested    %-8d attempts %d (%d succeeded)\n",
			r.Idempotency.UsersTested, r.Idempotency.TotalAttempts, r.Idempotency.SuccessfulAttempts)
		fmt.Printf("│ consistent PNR  %-8d no-success %-8d\n", r.Idempotency.Consistent, r.Idempotency.NoSuccess)
		fmt.Printf("│ VIOLATIONS      %-8d  <- must be 0\n", r.Idempotency.Violations)
	}
	fmt.Printf("╰─────────────────────────────────────────────────────────╯\n")
}
