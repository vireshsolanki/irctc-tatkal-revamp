package gateway

import (
	"encoding/json"
	"net/http"
	"strconv"
	"sync"
	"testing"
	"time"
)

func TestRateLimit_StationsEndpoint(t *testing.T) {
	var mu sync.Mutex
	currentTime := fixedNow
	clock := func() time.Time {
		mu.Lock()
		defer mu.Unlock()
		return currentTime
	}

	h := newHarness(t, harnessOptions{
		clock: clock,
		rateLimit: &RateLimitConfig{
			Requests: 3,
			Window:   time.Minute,
			Enabled:  true,
		},
	})

	doReq := func(ip string) (*http.Response, apiError) {
		t.Helper()
		req, err := http.NewRequest(http.MethodGet, h.server.URL+"/api/stations?q=a", nil)
		if err != nil {
			t.Fatalf("NewRequest failed: %v", err)
		}
		if ip != "" {
			req.Header.Set("X-Forwarded-For", ip)
		}
		resp, err := h.server.Client().Do(req)
		if err != nil {
			t.Fatalf("Do failed: %v", err)
		}
		defer resp.Body.Close()

		var errBody apiError
		if resp.StatusCode == http.StatusTooManyRequests {
			_ = json.NewDecoder(resp.Body).Decode(&errBody)
		}
		return resp, errBody
	}

	const ip1 = "198.51.100.1"
	const ip2 = "198.51.100.2"

	// First 3 requests from ip1 should succeed (200 OK)
	for i := 1; i <= 3; i++ {
		resp, _ := doReq(ip1)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("request %d from %s got status %d, want 200", i, ip1, resp.StatusCode)
		}
	}

	// 4th request from ip1 should return 429 with retryAfter > 0 in body and Retry-After header
	resp4, errBody4 := doReq(ip1)
	if resp4.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("4th request from %s got status %d, want 429", ip1, resp4.StatusCode)
	}
	retryHeader := resp4.Header.Get("Retry-After")
	if retryHeader == "" {
		t.Fatalf("expected Retry-After header on 429 response")
	}
	retryHeaderSec, err := strconv.Atoi(retryHeader)
	if err != nil || retryHeaderSec <= 0 {
		t.Fatalf("Retry-After header = %q, want positive integer", retryHeader)
	}
	if errBody4.RetryAfter <= 0 {
		t.Fatalf("response body retryAfter = %d, want > 0", errBody4.RetryAfter)
	}
	if errBody4.Message != "Too many requests." {
		t.Fatalf("response body message = %q, want 'Too many requests.'", errBody4.Message)
	}

	// Request from different IP is still 200 OK
	respDiff, _ := doReq(ip2)
	if respDiff.StatusCode != http.StatusOK {
		t.Fatalf("request from %s got status %d, want 200", ip2, respDiff.StatusCode)
	}

	// Advance clock by 61 seconds
	mu.Lock()
	currentTime = currentTime.Add(61 * time.Second)
	mu.Unlock()

	// First IP is 200 OK again
	respAfter, _ := doReq(ip1)
	if respAfter.StatusCode != http.StatusOK {
		t.Fatalf("request from %s after 61s got status %d, want 200", ip1, respAfter.StatusCode)
	}
}
