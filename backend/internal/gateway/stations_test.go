package gateway

import (
	"net/http"
	"net/url"
	"testing"
)

func TestStationsSearch(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{seedDir: "trains-planner"})

	tests := []struct {
		name string
		q    string
		want []string
	}{
		{name: "city expands all mapped codes", q: "Delhi", want: []string{"ANVT", "DLI", "NDLS", "NZM"}},
		{name: "hindi city expands all mapped codes", q: "दिल्ली", want: []string{"ANVT", "DLI", "NDLS", "NZM"}},
		{name: "hindi prefix", q: "नई", want: []string{"NDLS"}},
		{name: "gujarati station prefix", q: "અમદાવાદ જં", want: []string{"ADI"}},
		{name: "station code prefix", q: "rjp", want: []string{"RJPB"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			query := url.Values{"q": {tc.q}, "limit": {"5"}}.Encode()
			resp := doRequest(t, http.MethodGet, h.url("/api/stations?"+query), nil)
			raw := readBody(t, resp)
			if resp.StatusCode != http.StatusOK {
				t.Fatalf("status = %d, body = %s", resp.StatusCode, raw)
			}
			var body stationsResponse
			decodeInto(t, raw, &body)
			if len(body.Stations) != len(tc.want) {
				t.Fatalf("stations = %+v, want %v", body.Stations, tc.want)
			}
			for i, station := range body.Stations {
				if station.Code != tc.want[i] {
					t.Errorf("station[%d].Code = %q, want %q", i, station.Code, tc.want[i])
				}
			}
		})
	}
}

func TestStationsRejectsInvalidLimit(t *testing.T) {
	t.Parallel()
	h := newHarness(t, harnessOptions{seedDir: "trains-planner"})
	resp := doRequest(t, http.MethodGet, h.url("/api/stations?q=Delhi&limit=0"), nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body = %s", resp.StatusCode, readBody(t, resp))
	}
}
