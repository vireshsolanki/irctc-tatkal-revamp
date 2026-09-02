package gateway

import (
	"net/http"
	"strings"
	"time"

	"tatkal/internal/plans"
)

type planCreateRequest struct {
	TrainID          string       `json:"trainId"`
	ClassCode        string       `json:"classCode"`
	Date             string       `json:"date"`
	FromCode         string       `json:"fromCode"`
	ToCode           string       `json:"toCode"`
	PassengerIDs     []string     `json:"passengerIds"`
	PaymentMethodID  string       `json:"paymentMethodId"`
	FarePerPassenger int          `json:"farePerPassenger"`
	FallbackOrder    []string     `json:"fallbackOrder"`
	Origin           plans.Origin `json:"origin"`
}

func (g *Gateway) handlePlansCreate(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	userID := "guest"
	if g.auth != nil {
		claims, ok := g.verifyAccessToken(r)
		if !ok {
			writeEnvelope(w, http.StatusUnauthorized, msgSignInRequired, recoverySignInRequired)
			return
		}
		userID = claims.Sub
	}

	idempotencyKey := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if idempotencyKey == "" {
		writeEnvelope(w, http.StatusBadRequest, "Idempotency-Key header is required.", "Retry with a unique Idempotency-Key.")
		return
	}

	var req planCreateRequest
	if err := decodeTolerant(r, &req); err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Request payload is invalid.")
		return
	}

	profile, ok := g.byNumber[strings.TrimSpace(req.TrainID)]
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Train does not exist.")
		return
	}

	class, ok := findClass(profile, req.ClassCode)
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Class does not exist on this train.")
		return
	}

	parsedDate, err := time.ParseInLocation("2006-01-02", strings.TrimSpace(req.Date), g.location)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Invalid date format.")
		return
	}

	if !runsOn(profile.RunsOn, parsedDate) {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Train does not run on this date.")
		return
	}

	if len(req.PassengerIDs) < 1 || len(req.PassengerIDs) > 4 {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Must include between 1 and 4 passenger IDs.")
		return
	}

	if strings.TrimSpace(req.PaymentMethodID) == "" {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Payment method ID is required.")
		return
	}

	fromCode := strings.TrimSpace(req.FromCode)
	if fromCode == "" {
		fromCode = profile.FromCode
	}
	toCode := strings.TrimSpace(req.ToCode)
	if toCode == "" {
		toCode = profile.ToCode
	}

	fromIdx, err := profile.StopIndex(fromCode)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Origin station is not on the route.")
		return
	}

	toIdx, err := profile.StopIndex(toCode)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Destination station is not on the route.")
		return
	}

	if fromIdx >= toIdx {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", "Origin station must come before destination station.")
		return
	}

	if g.plans == nil {
		writeEnvelope(w, http.StatusInternalServerError, "This plan could not be saved.", "Plan store not configured.")
		return
	}

	passengerIDs := req.PassengerIDs
	if passengerIDs == nil {
		passengerIDs = []string{}
	}
	fallbackOrder := req.FallbackOrder
	if fallbackOrder == nil {
		fallbackOrder = []string{}
	}

	plan := plans.Plan{
		TrainID:          profile.Number,
		ClassCode:        class.Code,
		Date:             strings.TrimSpace(req.Date),
		FromCode:         fromCode,
		ToCode:           toCode,
		PassengerIDs:     passengerIDs,
		PaymentMethodID:  strings.TrimSpace(req.PaymentMethodID),
		FarePerPassenger: req.FarePerPassenger,
		FallbackOrder:    fallbackOrder,
		Origin:           req.Origin,
		Status:           "scheduled",
		CreatedAt:        g.now(),
	}

	saved, created, err := g.plans.Create(r.Context(), userID, idempotencyKey, plan)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This plan could not be saved.", err.Error())
		return
	}

	if created {
		writeJSON(w, http.StatusCreated, saved)
	} else {
		writeJSON(w, http.StatusOK, saved)
	}
}

func (g *Gateway) handlePlansGet(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" || g.plans == nil {
		writeEnvelope(w, http.StatusNotFound, "This plan could not be found.", "It may have expired or never been saved.")
		return
	}

	plan, found, err := g.plans.Get(r.Context(), id)
	if err != nil || !found {
		writeEnvelope(w, http.StatusNotFound, "This plan could not be found.", "It may have expired or never been saved.")
		return
	}

	writeJSON(w, http.StatusOK, plan)
}
