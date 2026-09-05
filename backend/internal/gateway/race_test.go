package gateway

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sync"
	"testing"
)

func jsonReader(v any) io.Reader {
	raw, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	return bytes.NewReader(raw)
}

// TestRaceConcurrentBookingsNoDoubleBerth hammers one small shard
// (22998/2A) with concurrent bookings, each carrying its own arm token and
// beacon proof, and asserts the allocator never double-assigns a berth and
// every outcome partitions cleanly into confirmed/waitlisted. Run with
// `go test -race` — that is the actual assertion here as much as the status
// bookkeeping below.
func TestRaceConcurrentBookingsNoDoubleBerth(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("22998")

	const n = 40
	type outcome struct {
		status int
		coach  string
		berth  int
	}
	results := make([]outcome, n)

	var wg sync.WaitGroup
	wg.Add(n)
	for i := 0; i < n; i++ {
		go func(i int) {
			defer wg.Done()

			armResp, err := http.Post(h.url("/api/arm"), "application/json", jsonReader(armRequest{TrainID: "22998", ClassCode: "2A", Date: journeyDate}))
			if err != nil {
				t.Errorf("arm[%d]: %v", i, err)
				return
			}
			armRaw, err := io.ReadAll(armResp.Body)
			armResp.Body.Close()
			if err != nil {
				t.Errorf("arm[%d] read body: %v", i, err)
				return
			}
			if armResp.StatusCode != http.StatusCreated {
				t.Errorf("arm[%d] status = %d, body = %s", i, armResp.StatusCode, armRaw)
				return
			}
			var arm armResponse
			if err := json.Unmarshal(armRaw, &arm); err != nil {
				t.Errorf("arm[%d] decode: %v", i, err)
				return
			}

			idemKey := fmt.Sprintf("race-berth-%d", i)
			proof := computeProof(arm.Beacon, arm.Token, idemKey)
			req := bookRequest{
				TrainID: "22998", ClassCode: "2A", Date: journeyDate,
				Passengers:       []passengerJSON{{ID: "p", Name: fmt.Sprintf("Racer %d", i), Age: 30, Type: "Adult"}},
				FarePerPassenger: 2565, Token: arm.Token, Proof: proof, IdempotencyKey: idemKey,
			}
			bookResp, err := http.Post(h.url("/api/book"), "application/json", jsonReader(req))
			if err != nil {
				t.Errorf("book[%d]: %v", i, err)
				return
			}
			bookRaw, err := io.ReadAll(bookResp.Body)
			bookResp.Body.Close()
			if err != nil {
				t.Errorf("book[%d] read body: %v", i, err)
				return
			}

			var result bookingResult
			if bookResp.StatusCode == http.StatusCreated || bookResp.StatusCode == http.StatusAccepted {
				_ = json.Unmarshal(bookRaw, &result)
			}
			results[i] = outcome{status: bookResp.StatusCode, coach: result.Coach, berth: result.Berth}
		}(i)
	}
	wg.Wait()

	if t.Failed() {
		return
	}

	seen := make(map[string]int)
	confirmed, waitlisted, other := 0, 0, 0
	for _, r := range results {
		switch r.status {
		case http.StatusCreated:
			confirmed++
			key := fmt.Sprintf("%s#%d", r.coach, r.berth)
			seen[key]++
			if seen[key] > 1 {
				t.Errorf("berth %s double-assigned", key)
			}
		case http.StatusAccepted:
			waitlisted++
		default:
			other++
		}
	}
	if other != 0 {
		t.Errorf("unexpected non-2xx outcomes: %d (want every request confirmed or waitlisted)", other)
	}
	if confirmed+waitlisted != n {
		t.Errorf("confirmed(%d)+waitlisted(%d) != n(%d)", confirmed, waitlisted, n)
	}
	if confirmed == 0 {
		t.Error("expected at least one confirmed booking among the race")
	}
}

// TestRaceConcurrentTrainsAndOpsDuringBooking hits /api/trains and
// /api/ops/dashboard continuously while bookings are in flight on a
// different train, to catch data races between the read-heavy listing paths
// and the write-heavy booking path (run with -race).
func TestRaceConcurrentTrainsAndOpsDuringBooking(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("16588")

	stop := make(chan struct{})
	var readers sync.WaitGroup

	reader := func(path string) {
		defer readers.Done()
		for {
			select {
			case <-stop:
				return
			default:
			}
			resp, err := http.Get(h.url(path))
			if err != nil {
				t.Errorf("GET %s: %v", path, err)
				return
			}
			_, _ = io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
			if resp.StatusCode != http.StatusOK {
				t.Errorf("GET %s status = %d", path, resp.StatusCode)
				return
			}
		}
	}
	readers.Add(2)
	go reader("/api/trains")
	go reader("/api/ops/dashboard")

	const bookers = 15
	var bookersWG sync.WaitGroup
	bookersWG.Add(bookers)
	for i := 0; i < bookers; i++ {
		go func(i int) {
			defer bookersWG.Done()

			armResp, err := http.Post(h.url("/api/arm"), "application/json", jsonReader(armRequest{TrainID: "16588", ClassCode: "SL", Date: journeyDate}))
			if err != nil {
				t.Errorf("arm: %v", err)
				return
			}
			raw, err := io.ReadAll(armResp.Body)
			armResp.Body.Close()
			if err != nil {
				t.Errorf("arm read: %v", err)
				return
			}
			var arm armResponse
			if err := json.Unmarshal(raw, &arm); err != nil {
				t.Errorf("arm decode: %v, body = %s", err, raw)
				return
			}

			idemKey := fmt.Sprintf("race-ops-%d", i)
			proof := computeProof(arm.Beacon, arm.Token, idemKey)
			req := bookRequest{
				TrainID: "16588", ClassCode: "SL", Date: journeyDate,
				Passengers:       []passengerJSON{{ID: "p", Name: "Racer", Age: 30, Type: "Adult"}},
				FarePerPassenger: 615, Token: arm.Token, Proof: proof, IdempotencyKey: idemKey,
			}
			bookResp, err := http.Post(h.url("/api/book"), "application/json", jsonReader(req))
			if err != nil {
				t.Errorf("book: %v", err)
				return
			}
			bookRaw, _ := io.ReadAll(bookResp.Body)
			bookResp.Body.Close()
			if bookResp.StatusCode != http.StatusCreated && bookResp.StatusCode != http.StatusAccepted {
				t.Errorf("book status = %d, body = %s", bookResp.StatusCode, bookRaw)
			}
		}(i)
	}

	bookersWG.Wait()
	close(stop)
	readers.Wait()
}

// TestRaceConcurrentTrainsDuringOriginBudgetExhaustion hammers /api/trains
// (which now reads Shard.OriginBudget under stateMu.RLock — see
// provisionalDay in trains.go) on the SAME train/class/date that a swarm of
// concurrent bookings is actively consuming/restoring via
// Shard.consumeBudget/restoreBudget (stateMu.Lock). It exists specifically to
// exercise the origin-budget read/write pair the truthful-AVL clamp added,
// on top of the broader listing-vs-booking coverage above (run with -race).
func TestRaceConcurrentTrainsDuringOriginBudgetExhaustion(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{})
	journeyDate := h.nextJourneyDate("22998")
	baseDateQuery := "?date=" + h.previousJourneyDate("22998", journeyDate)

	stop := make(chan struct{})
	var readers sync.WaitGroup
	readers.Add(1)
	go func() {
		defer readers.Done()
		for {
			select {
			case <-stop:
				return
			default:
			}
			resp, err := http.Get(h.url("/api/trains" + baseDateQuery))
			if err != nil {
				t.Errorf("GET /api/trains: %v", err)
				return
			}
			_, _ = io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
			if resp.StatusCode != http.StatusOK {
				t.Errorf("GET /api/trains status = %d", resp.StatusCode)
				return
			}
		}
	}()

	const bookers = 30
	var bookersWG sync.WaitGroup
	bookersWG.Add(bookers)
	for i := 0; i < bookers; i++ {
		go func(i int) {
			defer bookersWG.Done()

			armResp, err := http.Post(h.url("/api/arm"), "application/json", jsonReader(armRequest{TrainID: "22998", ClassCode: "2A", Date: journeyDate}))
			if err != nil {
				t.Errorf("arm: %v", err)
				return
			}
			raw, err := io.ReadAll(armResp.Body)
			armResp.Body.Close()
			if err != nil {
				t.Errorf("arm read: %v", err)
				return
			}
			var arm armResponse
			if err := json.Unmarshal(raw, &arm); err != nil {
				t.Errorf("arm decode: %v, body = %s", err, raw)
				return
			}

			idemKey := fmt.Sprintf("race-budget-%d", i)
			proof := computeProof(arm.Beacon, arm.Token, idemKey)
			req := bookRequest{
				TrainID: "22998", ClassCode: "2A", Date: journeyDate,
				Passengers:       []passengerJSON{{ID: "p", Name: "Racer", Age: 30, Type: "Adult"}},
				FarePerPassenger: 2565, Token: arm.Token, Proof: proof, IdempotencyKey: idemKey,
			}
			bookResp, err := http.Post(h.url("/api/book"), "application/json", jsonReader(req))
			if err != nil {
				t.Errorf("book: %v", err)
				return
			}
			bookRaw, _ := io.ReadAll(bookResp.Body)
			bookResp.Body.Close()
			if bookResp.StatusCode != http.StatusCreated && bookResp.StatusCode != http.StatusAccepted {
				t.Errorf("book status = %d, body = %s", bookResp.StatusCode, bookRaw)
			}
		}(i)
	}

	bookersWG.Wait()
	close(stop)
	readers.Wait()
}
