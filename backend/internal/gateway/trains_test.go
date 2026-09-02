package gateway

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func fetchTrains(t *testing.T, h *harness, query string) trainsResponse {
	t.Helper()
	resp := doRequest(t, http.MethodGet, h.url("/api/trains"+query), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/trains%s status = %d, body = %s", query, resp.StatusCode, raw)
	}
	var out trainsResponse
	decodeInto(t, raw, &out)
	return out
}

func TestPlannerTrainSearch(t *testing.T) {
	t.Parallel()
	reliabilityDir := t.TempDir()
	if err := os.WriteFile(filepath.Join(reliabilityDir, "12310.json"), []byte(`{"trainNumber":"12310","avgDelayMin":18,"onTimePct30d":85.5}`), 0o600); err != nil {
		t.Fatalf("write reliability fixture: %v", err)
	}
	h := newHarness(t, harnessOptions{seedDir: "trains-planner", reliabilityDir: reliabilityDir})

	tests := []struct {
		name  string
		query string
		check func(*testing.T, []trainJSON)
	}{
		{
			name:  "city alias, exact running date, class, and planner fields",
			query: "?from=Delhi&to=Patna&date=2026-09-04&days=1&classCode=3A&sort=cheapest",
			check: func(t *testing.T, trains []trainJSON) {
				if len(trains) != 3 {
					t.Fatalf("len(trains) = %d, want 3", len(trains))
				}
				train := findTrainJSON(t, trains, "12310")
				if train.FromCode != "NDLS" || train.ToCode != "DNR" || train.BoardingStation == "" || train.AlightingStation == "" || train.DurationMin <= 0 {
					t.Fatalf("segment fields = %+v", train)
				}
				if train.Reliability == nil || train.Reliability.AvgDelayMin != 18 || train.Reliability.OnTimePct != 85.5 {
					t.Fatalf("reliability = %+v", train.Reliability)
				}
				if len(train.Classes) != 1 || train.Classes[0].Code != "3A" || train.Classes[0].TatkalCharge != 400 {
					t.Fatalf("classes = %+v", train.Classes)
				}
				if train.Demand != (demandJSON{Planned: 0, Seats: 24}) {
					t.Fatalf("demand = %+v, want planned 0 seats 24", train.Demand)
				}
				if len(train.Classes[0].Availability) != 1 || train.Classes[0].Availability[0].Date != "2026-09-04" {
					t.Fatalf("availability = %+v", train.Classes[0].Availability)
				}
			},
		},
		{
			name:  "interior stop pair",
			query: "?from=CNB&to=RJPB&date=2026-09-04&days=1&limit=8",
			check: func(t *testing.T, trains []trainJSON) {
				train := findTrainJSON(t, trains, "12310")
				if train.FromCode != "CNB" || train.ToCode != "RJPB" || train.DurationMin <= 0 {
					t.Fatalf("interior journey = %+v", train)
				}
			},
		},
		{
			name:  "weekly special appears only on its running day",
			query: "?from=Ahmedabad&to=Mumbai&date=2026-09-05&days=1&classCode=2A",
			check: func(t *testing.T, trains []trainJSON) {
				train := findTrainJSON(t, trains, "09562")
				if !train.IsSpecial || train.SpecialReason == "" {
					t.Fatalf("special fields = %+v", train)
				}
			},
		},
		{
			name:  "weekly special does not shift to tomorrow",
			query: "?from=Ahmedabad&to=Mumbai&date=2026-09-06&days=1&classCode=2A",
			check: func(t *testing.T, trains []trainJSON) {
				for _, train := range trains {
					if train.Number == "09562" {
						t.Fatal("09562 returned on a non-running Sunday")
					}
				}
			},
		},
		{
			name:  "departure window uses the selected boarding stop",
			query: "?from=Ahmedabad&to=Mumbai&date=2026-09-05&days=1&classCode=2A&departAfter=21:00&departBefore=21:35",
			check: func(t *testing.T, trains []trainJSON) {
				if len(trains) != 1 || trains[0].Number != "09562" {
					t.Fatalf("time-filtered trains = %+v, want only 09562", trains)
				}
			},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) { tc.check(t, fetchTrains(t, h, tc.query).Trains) })
	}
}

func TestTatkalCharge(t *testing.T) {
	t.Parallel()
	tests := []struct {
		code       string
		fare, want int
	}{
		{code: "2S", fare: 50, want: 10}, {code: "2S", fare: 999, want: 15},
		{code: "SL", fare: 200, want: 100}, {code: "SL", fare: 1000, want: 200},
		{code: "CC", fare: 500, want: 150}, {code: "3A", fare: 2000, want: 400},
		{code: "2A", fare: 1000, want: 400}, {code: "1A", fare: 2000, want: 500},
	}
	for _, tc := range tests {
		t.Run(tc.code, func(t *testing.T) {
			if got := tatkalCharge(tc.code, tc.fare); got != tc.want {
				t.Fatalf("tatkalCharge(%s, %d) = %d, want %d", tc.code, tc.fare, got, tc.want)
			}
		})
	}
}

func findTrainJSON(t *testing.T, trains []trainJSON, number string) trainJSON {
	t.Helper()
	for _, train := range trains {
		if train.Number == number {
			return train
		}
	}
	t.Fatalf("train %s not found in response", number)
	return trainJSON{}
}

func TestTrainsListsEnrichedOnly(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := fetchTrains(t, h, "")
	if got, want := len(resp.Trains), 3; got != want {
		t.Fatalf("len(trains) = %d, want %d", got, want)
	}

	seen := make(map[string]bool, len(resp.Trains))
	for _, train := range resp.Trains {
		seen[train.Number] = true
		if !train.Illustrative {
			t.Fatalf("train %s illustrative = false, want true", train.Number)
		}
	}
	for _, want := range []string{"20686", "22998", "16588"} {
		if !seen[want] {
			t.Fatalf("expected enriched train %s in response, got %+v", want, seen)
		}
	}
	for _, absent := range []string{"12001", "12951", "22691"} {
		if seen[absent] {
			t.Fatalf("legacy (non-enriched) train %s must be absent from /api/trains", absent)
		}
	}
}

func TestTrainsFixtureLiterals(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := fetchTrains(t, h, "")
	train := findTrainJSON(t, resp.Trains, "20686")

	if train.Name != "GANDHIDHAM EXP" {
		t.Fatalf("name = %q, want GANDHIDHAM EXP", train.Name)
	}
	if train.From != "YESVANTPUR JN" || train.To != "SURAT" {
		t.Fatalf("from/to = %q/%q, want YESVANTPUR JN/SURAT", train.From, train.To)
	}
	if train.Departure != "00:03" {
		t.Fatalf("departure = %q, want 00:03", train.Departure)
	}
	if train.Arrival != "01:38" {
		t.Fatalf("arrival = %q, want 01:38", train.Arrival)
	}
	if train.Duration != "25:35" {
		t.Fatalf("duration = %q, want 25:35", train.Duration)
	}
	if len(train.Classes) != 1 || train.Classes[0].Code != "SL" || train.Classes[0].Fare != 680 {
		t.Fatalf("classes = %+v, want single SL @ 680", train.Classes)
	}
	if train.Classes[0].Label != "Sleeper" {
		t.Fatalf("label = %q, want Sleeper", train.Classes[0].Label)
	}
}

// sundayBaseQuery pins /api/trains to a known Sunday (2026-08-23) regardless
// of the harness's Clock, which is intentionally close to real wall-clock
// time (see fixedNow in setup_test.go) so booking flows don't trip the
// engine's internal real-time token checks. Only the trains-listing tests
// need a specific calendar weekday, and ?date always wins over the Clock.
const sundayBaseQuery = "?date=2026-08-23"

func TestTrainsDayZeroClosed(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := fetchTrains(t, h, sundayBaseQuery)
	train := findTrainJSON(t, resp.Trains, "20686")
	if len(train.Classes) == 0 || len(train.Classes[0].Availability) != 7 {
		t.Fatalf("availability length = %v, want 7", train.Classes)
	}

	// Assert via a raw map so a JSON `null` is unambiguous (a *int zero value
	// and JSON null both decode to nil in Go — decoding into map[string]any
	// keeps the literal absence of a number visible).
	resp2 := doRequest(t, http.MethodGet, h.url("/api/trains"+sundayBaseQuery), nil)
	raw := readBody(t, resp2)
	var generic map[string]any
	decodeInto(t, raw, &generic)

	trainsAny := generic["trains"].([]any)
	var dayZero map[string]any
	for _, item := range trainsAny {
		trainMap := item.(map[string]any)
		if trainMap["number"] == "20686" {
			classes := trainMap["classes"].([]any)
			availability := classes[0].(map[string]any)["availability"].([]any)
			dayZero = availability[0].(map[string]any)
			break
		}
	}
	if dayZero == nil {
		t.Fatal("could not locate day-0 availability entry for 20686")
	}
	if dayZero["state"] != "CLOSED" {
		t.Fatalf("day0 state = %v, want CLOSED", dayZero["state"])
	}
	if dayZero["value"] != "Not open" {
		t.Fatalf("day0 value = %v, want %q", dayZero["value"], "Not open")
	}
	if dayZero["confirmChance"] != nil {
		t.Fatalf("day0 confirmChance = %v, want JSON null", dayZero["confirmChance"])
	}
	if dayZero["date"] != "2026-08-23" {
		t.Fatalf("day0 date = %v, want 2026-08-23 (20686 runs every day)", dayZero["date"])
	}
}

func TestTrainsRunningDaysHonorRunsOn(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := fetchTrains(t, h, sundayBaseQuery)

	always := findTrainJSON(t, resp.Trains, "20686")
	wantAlways := []string{"2026-08-23", "2026-08-24", "2026-08-25", "2026-08-26", "2026-08-27", "2026-08-28", "2026-08-29"}
	gotAlways := datesOf(always.Classes[0].Availability)
	if strings.Join(gotAlways, ",") != strings.Join(wantAlways, ",") {
		t.Fatalf("20686 running days = %v, want %v (runs every day, base = Sunday 2026-08-23)", gotAlways, wantAlways)
	}

	// 22998 runs Mon/Tue/Thu/Fri/Sat only (runsOn [1,2,4,5,6]); from a Sunday
	// base it must skip both the base Sunday itself and the Wednesday inside
	// the window.
	skips := findTrainJSON(t, resp.Trains, "22998")
	wantSkips := []string{"2026-08-24", "2026-08-25", "2026-08-27", "2026-08-28", "2026-08-29", "2026-08-31", "2026-09-01"}
	gotSkips := datesOf(skips.Classes[0].Availability)
	if strings.Join(gotSkips, ",") != strings.Join(wantSkips, ",") {
		t.Fatalf("22998 running days = %v, want %v", gotSkips, wantSkips)
	}
	for _, dateStr := range gotSkips {
		parsed, err := time.Parse("2006-01-02", dateStr)
		if err != nil {
			t.Fatalf("parse %q: %v", dateStr, err)
		}
		if parsed.Weekday() == time.Sunday || parsed.Weekday() == time.Wednesday {
			t.Fatalf("22998 running day %s falls on %s, which is not in runsOn", dateStr, parsed.Weekday())
		}
	}
	// Day 0 for 22998 is the first running day at/after the Sunday base — the
	// base date itself (Sunday) is skipped entirely, not just marked closed.
	if skips.Classes[0].Availability[0].Date != "2026-08-24" {
		t.Fatalf("22998 day0 date = %s, want 2026-08-24", skips.Classes[0].Availability[0].Date)
	}
	if skips.Classes[0].Availability[0].State != "CLOSED" || skips.Classes[0].Availability[0].Value != "Not open" {
		t.Fatalf("22998 day0 = %+v, want CLOSED/Not open", skips.Classes[0].Availability[0])
	}
}

func datesOf(days []dayJSON) []string {
	out := make([]string, len(days))
	for i, d := range days {
		out[i] = d.Date
	}
	return out
}

func TestTrainsPrefixFilter(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	byCode := fetchTrains(t, h, "?from=ypr&to=sur")
	if len(byCode.Trains) != 3 {
		t.Fatalf("from=ypr&to=sur matched %d trains, want 3", len(byCode.Trains))
	}

	byName := fetchTrains(t, h, "?from=yesvant")
	if len(byName.Trains) != 3 {
		t.Fatalf("from=yesvant matched %d trains, want 3", len(byName.Trains))
	}

	none := fetchTrains(t, h, "?from=zzz-nowhere")
	if len(none.Trains) != 0 {
		t.Fatalf("from=zzz-nowhere matched %d trains, want 0", len(none.Trains))
	}
}

func TestTrainsFailParamExactEnvelope(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := doRequest(t, http.MethodGet, h.url("/api/trains?fail=1"), nil)
	raw := readBody(t, resp)
	if resp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503; body = %s", resp.StatusCode, raw)
	}
	var envelope apiError
	decodeInto(t, raw, &envelope)
	if envelope.Message != "Availability could not be loaded." {
		t.Fatalf("message = %q", envelope.Message)
	}
	if envelope.Recovery != "Try again when your connection is ready." {
		t.Fatalf("recovery = %q", envelope.Recovery)
	}
}

func TestTrainsUnknownParamsIgnored(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	resp := fetchTrains(t, h, "?sort=price&filters=fast&schedule=full&quota=Tatkal")
	if len(resp.Trains) != 3 {
		t.Fatalf("len(trains) = %d, want 3 (unknown params must be ignored)", len(resp.Trains))
	}
}

// TestTrainsClampsToOriginBudgetWhenExhausted is the truthful-AVL regression:
// once YPR's per-origin fairness budget on 22998/2A is exhausted, /api/trains
// must show WL for that date even though the shard's raw physical
// availability (and other origins' budgets) still has plenty of room. Before
// the fix, /api/trains read only shard.Feed()'s physical free count and kept
// promising "AVL n" seats a YPR passenger could never actually book.
func TestTrainsClampsToOriginBudgetWhenExhausted(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})

	const bookingDate = "2026-08-24" // Monday — a running day for 22998
	// A base date a few days earlier (also a running day for 22998) so
	// bookingDate lands at a non-zero index in the 7-day window; index 0 is
	// always forced CLOSED regardless of shard state, which would hide the
	// clamp this test is checking.
	const baseDateQuery = "?date=2026-08-21"

	h.fillToWaitlistBoundary("22998", "2A", bookingDate, 2565, "trains-budget-fill", 60)

	// Confirm the underlying shard still has real physical room left, and
	// that YPR's tracked budget is what actually hit zero — otherwise this
	// test would not be distinguishing "truthfully out of budget" from
	// "genuinely sold out".
	journeyDate, err := time.Parse("2006-01-02", bookingDate)
	if err != nil {
		t.Fatalf("parse booking date: %v", err)
	}
	shard, err := h.registry.ShardFor("22998", "2A", journeyDate)
	if err != nil {
		t.Fatalf("ShardFor() error = %v", err)
	}
	physicalFree := shard.Feed().Availability["YPR:ST"]
	if physicalFree <= 0 {
		t.Fatalf("physicalFree = %d, want > 0 (other capacity must remain for this to be a meaningful test)", physicalFree)
	}
	budget, ok := shard.OriginBudget("YPR")
	if !ok {
		t.Fatal("OriginBudget(YPR) ok = false, want true (YPR has a tracked budget)")
	}
	if budget != 0 {
		t.Fatalf("OriginBudget(YPR) = %d, want 0 (exhausted by fillToWaitlistBoundary)", budget)
	}

	resp := fetchTrains(t, h, baseDateQuery)
	train := findTrainJSON(t, resp.Trains, "22998")
	var class2A *classJSON
	for i := range train.Classes {
		if train.Classes[i].Code == "2A" {
			class2A = &train.Classes[i]
		}
	}
	if class2A == nil {
		t.Fatal("22998 has no 2A class in the response")
	}

	var target *dayJSON
	for i := range class2A.Availability {
		if class2A.Availability[i].Date == bookingDate {
			target = &class2A.Availability[i]
		}
	}
	if target == nil {
		t.Fatalf("no availability entry for %s in %v", bookingDate, datesOf(class2A.Availability))
	}
	if target.State != "WL" {
		t.Fatalf("state = %q, want WL — physicalFree=%d is still > 0, so a raw-feed read would wrongly report AVL", target.State, physicalFree)
	}
	if !strings.HasPrefix(target.Value, "WL ") {
		t.Fatalf("value = %q, want \"WL n\"", target.Value)
	}
	if target.ConfirmChance == nil {
		t.Fatal("confirmChance = nil, want a WL confirmChance (not the CLOSED null)")
	}
}
