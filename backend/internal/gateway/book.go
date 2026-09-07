package gateway

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"tatkal/internal/accounts"
	"tatkal/internal/booking"
	"tatkal/internal/metrics"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

const quotaTatkal = "Tatkal"
const railWalletMethodPrimary = "railwallet-primary"

const (
	msgPaymentFail      = "The payment handoff did not finish."
	recoveryPaymentFail = "Your passengers and preferences are still saved."

	msgReArm      = "This booking could not be verified."
	recoveryReArm = "Re-open the Ready Room to re-arm, then try again."

	msgSoldOut      = "Seats for this train were taken at confirm time."
	recoverySoldOut = "Pick another day or class — your passengers stay saved."

	msgChartFrozen   = "Booking for this train and date has closed."
	msgWindowNotOpen = "Tatkal booking is not open for this train yet."

	msgQueuePending      = "Your queue slot is not open yet."
	recoveryQueuePending = "Keep the Ready Room open and try again in a moment."

	msgPnrNotFound      = "This PNR could not be found."
	recoveryPnrNotFound = "Check the number or make a new booking."

	msgPaymentMethodRequired   = "Choose a payment method before the booking window opens."
	recoveryPaymentMethodSetup = "Save a payment method, then retry this booking."

	msgInsufficientFunds      = "This payment method could not cover the fare."
	recoveryInsufficientFunds = "Add more RailwayCoins or choose another saved method."
)

type passengerJSON struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Age  int    `json:"age"`
	Type string `json:"type"`
}

type bookRequest struct {
	TrainID          string          `json:"trainId"`
	ClassCode        string          `json:"classCode"`
	Date             string          `json:"date"`
	Passengers       []passengerJSON `json:"passengers"`
	PaymentMethodID  string          `json:"paymentMethodId"`
	FarePerPassenger int             `json:"farePerPassenger"`
	Fail             bool            `json:"fail"`
	Token            string          `json:"token"`
	Proof            string          `json:"proof"`
	IdempotencyKey   string          `json:"idempotencyKey"`
	AutoWaitlist     *bool           `json:"autoWaitlist"`
}

type bookingResult struct {
	PNR              string `json:"pnr"`
	TrainID          string `json:"trainId"`
	ClassCode        string `json:"classCode"`
	Date             string `json:"date"`
	Quota            string `json:"quota"`
	PassengerCount   int    `json:"passengerCount"`
	Fare             int    `json:"fare"`
	Status           string `json:"status"`
	Coach            string `json:"coach"`
	Berth            int    `json:"berth"`
	WaitlistPosition int    `json:"waitlistPosition,omitempty"`
	BookedAt         int64  `json:"bookedAt"`
}

// pnrRecord is the gateway's own PNR -> booking-context index. The booking
// engine only tracks tickets by idempotency key; the gateway holds the
// passenger/quota/fare details the frontend PNR page needs.
type pnrRecord struct {
	IdemKey          string          `json:"idemKey"`
	Passengers       []passengerJSON `json:"passengers"`
	Quota            string          `json:"quota"`
	FarePerPassenger int             `json:"farePerPassenger"`
	BookedAt         int64           `json:"bookedAt"`
	TrainNumber      string          `json:"trainNumber"`
	ClassCode        string          `json:"classCode"`
	Date             string          `json:"date"`
}

func (g *Gateway) storePNR(ctx context.Context, pnr string, record pnrRecord) {
	g.pnrIndex.Store(pnr, record)
	if g == nil || g.store == nil {
		return
	}
	payload, err := json.Marshal(record)
	if err != nil {
		return
	}
	_ = g.store.SavePNR(ctx, store.PNRRecord{
		PNR:            pnr,
		IdempotencyKey: record.IdemKey,
		Payload:        payload,
		UpdatedAt:      time.Now().UTC(),
	})
}

func (g *Gateway) loadPNR(ctx context.Context, pnr string) (pnrRecord, bool) {
	value, ok := g.pnrIndex.Load(pnr)
	if !ok {
		if g == nil || g.store == nil {
			return pnrRecord{}, false
		}
		record, ok, err := g.store.GetPNR(ctx, pnr)
		if err != nil || !ok || len(record.Payload) == 0 {
			return pnrRecord{}, false
		}
		var cached pnrRecord
		if err := json.Unmarshal(record.Payload, &cached); err != nil {
			return pnrRecord{}, false
		}
		g.pnrIndex.Store(pnr, cached)
		return cached, true
	}
	return value.(pnrRecord), true
}

func (g *Gateway) handleBook(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	if wantsFail(r) {
		writeEnvelope(w, http.StatusServiceUnavailable, msgPaymentFail, recoveryPaymentFail)
		return
	}

	var req bookRequest
	if err := decodeTolerant(r, &req); err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This booking could not be read.", "Check the request and try again.")
		return
	}

	if req.Fail {
		writeEnvelope(w, http.StatusServiceUnavailable, msgPaymentFail, recoveryPaymentFail)
		return
	}

	if len(req.Passengers) < 1 || len(req.Passengers) > 6 {
		writeEnvelope(w, http.StatusBadRequest, "Passenger count must be between 1 and 6.", "Adjust passengers and try again.")
		return
	}

	profile, ok := g.byNumber[strings.TrimSpace(req.TrainID)]
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This train could not be found.", "Pick a train from the results list.")
		return
	}
	class, ok := findClass(profile, req.ClassCode)
	if !ok {
		writeEnvelope(w, http.StatusBadRequest, "This class could not be found.", "Pick a class from the results list.")
		return
	}
	journeyDate, err := time.ParseInLocation("2006-01-02", strings.TrimSpace(req.Date), g.location)
	if err != nil {
		writeEnvelope(w, http.StatusBadRequest, "This date could not be read.", "Pick a date from the results list.")
		return
	}
	window := g.resolveWindow(profile, class.Code, journeyDate)
	switch window.State {
	case "upcoming":
		openAt := time.UnixMilli(window.OpensAt).In(g.location).Format("Mon, 02 Jan 2006 15:04 MST")
		writeEnvelope(w, http.StatusConflict, msgWindowNotOpen, "Return after "+openAt+".")
		return
	case "closed":
		writeEnvelope(w, http.StatusConflict, msgChartFrozen, recoverySoldOut)
		return
	}

	claims, err := g.tokens.Verify(req.Token, g.now())
	if err != nil {
		g.metrics.IncVerificationRejects(metrics.ModeRevamp)
		writeEnvelope(w, http.StatusUnauthorized, msgReArm, recoveryReArm)
		return
	}

	admission := g.revamp.Admission()
	if admission == nil || !admission.VerifyProof(req.Token, req.IdempotencyKey, req.Proof) {
		g.metrics.IncVerificationRejects(metrics.ModeRevamp)
		writeEnvelope(w, http.StatusUnauthorized, msgReArm, recoveryReArm)
		return
	}
	if accessClaims, ok := g.verifyAccessToken(r); ok && accessClaims.Sub != claims.Subject {
		g.metrics.IncVerificationRejects(metrics.ModeRevamp)
		writeEnvelope(w, http.StatusUnauthorized, msgReArm, recoveryReArm)
		return
	}
	if g.revamp.OrderPolicy() == booking.OrderRandomised && !admission.Admit(claims.QueuePosition, g.now()) {
		g.writeBookError(w, booking.ErrAdmissionPending)
		return
	}

	autoWaitlist := true
	if req.AutoWaitlist != nil {
		autoWaitlist = *req.AutoWaitlist
	}

	// Fast reject from memory before any wallet round trip: when this journey
	// cannot be allocated right now, answer from the allocator's counters and the
	// origin fairness budget instead of opening a Postgres hold that would only be
	// released again. Semantics match RevampService.Book: no physical berth on the
	// route → ErrSoldOut (never waitlisted); origin budget exhausted → the caller
	// either waitlists (autoWaitlist, handled by Book below) or is rejected now.
	if shard, err := g.registry.ShardFor(profile.Number, class.Code, journeyDate); err == nil {
		feed := shard.Feed()
		free := feed.Availability[routeKey(profile.FromCode, profile.ToCode)]
		if free == 0 {
			g.metrics.IncRequests(metrics.ModeRevamp)
			g.metrics.IncRejects(metrics.ModeRevamp)
			g.writeBookError(w, booking.ErrSoldOut)
			return
		}
		if budget, ok := shard.OriginBudget(profile.FromCode); ok && budget == 0 && !autoWaitlist {
			g.metrics.IncRequests(metrics.ModeRevamp)
			g.metrics.IncRejects(metrics.ModeRevamp)
			g.writeBookError(w, booking.ErrOriginBudgetExhausted)
			return
		}
	}
	amountPaise := int64(req.FarePerPassenger) * 100 * int64(len(req.Passengers))
	paymentToken := ""
	if g.wallet != nil {
		if !validRailWalletMethod(req.PaymentMethodID) {
			writeEnvelope(w, http.StatusBadRequest, msgPaymentMethodRequired, recoveryPaymentMethodSetup)
			return
		}
		ttl := time.Until(claims.ExpiresAt)
		if ttl <= 0 {
			writeEnvelope(w, http.StatusUnauthorized, msgReArm, recoveryReArm)
			return
		}
		authorization, err := g.wallet.Authorize(r.Context(), claims.Subject, amountPaise, ttl, "gateway-book:"+req.IdempotencyKey)
		if err != nil {
			g.writeWalletError(w, err)
			return
		}
		paymentToken = authorization.Token
	}

	bookingReq := booking.Request{
		TrainNumber:     profile.Number,
		ClassCode:       class.Code,
		OriginCode:      profile.FromCode,
		DestinationCode: profile.ToCode,
		JourneyDate:     journeyDate,
		UserID:          claims.Subject,
		AmountPaise:     amountPaise,
		IdempotencyKey:  req.IdempotencyKey,
		BookingToken:    req.Token,
		PaymentToken:    paymentToken,
		AutoWaitlist:    autoWaitlist,
	}

	ticket, err := g.revamp.Book(r.Context(), bookingReq)
	if err != nil {
		g.writeBookError(w, err)
		return
	}

	if ticket.Status == booking.StatusPending {
		waitCtx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		ticket, err = g.revamp.Wait(waitCtx, req.IdempotencyKey)
		cancel()
		if err != nil {
			writeEnvelope(w, http.StatusServiceUnavailable, msgPaymentFail, recoveryPaymentFail)
			return
		}
	}

	fare := req.FarePerPassenger * len(req.Passengers)
	bookedAt := g.now().UnixMilli()
	if cached, ok := g.loadPNR(r.Context(), ticket.PNR); ok && cached.IdemKey == req.IdempotencyKey && cached.BookedAt > 0 {
		bookedAt = cached.BookedAt
	}

	switch ticket.Status {
	case booking.StatusConfirmed:
		coach, seat, coachErr := profile.CoachFor(class.Code, ticket.Berth)
		if coachErr != nil {
			writeEnvelope(w, http.StatusServiceUnavailable, msgPaymentFail, recoveryPaymentFail)
			return
		}
		g.storePNR(r.Context(), ticket.PNR, pnrRecord{
			IdemKey:          req.IdempotencyKey,
			Passengers:       req.Passengers,
			Quota:            quotaTatkal,
			FarePerPassenger: req.FarePerPassenger,
			BookedAt:         bookedAt,
			TrainNumber:      profile.Number,
			ClassCode:        class.Code,
			Date:             req.Date,
		})
		writeJSON(w, http.StatusCreated, bookingResult{
			PNR:            ticket.PNR,
			TrainID:        profile.Number,
			ClassCode:      class.Code,
			Date:           req.Date,
			Quota:          quotaTatkal,
			PassengerCount: len(req.Passengers),
			Fare:           fare,
			Status:         "confirmed",
			Coach:          coach,
			Berth:          seat,
			BookedAt:       bookedAt,
		})
	case booking.StatusWaitlisted:
		g.storePNR(r.Context(), ticket.PNR, pnrRecord{
			IdemKey:          req.IdempotencyKey,
			Passengers:       req.Passengers,
			Quota:            quotaTatkal,
			FarePerPassenger: req.FarePerPassenger,
			BookedAt:         bookedAt,
			TrainNumber:      profile.Number,
			ClassCode:        class.Code,
			Date:             req.Date,
		})
		writeJSON(w, http.StatusAccepted, bookingResult{
			PNR:              ticket.PNR,
			TrainID:          profile.Number,
			ClassCode:        class.Code,
			Date:             req.Date,
			Quota:            quotaTatkal,
			PassengerCount:   len(req.Passengers),
			Fare:             fare,
			Status:           "waitlisted",
			Coach:            "",
			Berth:            0,
			WaitlistPosition: ticket.WaitlistPosition,
			BookedAt:         bookedAt,
		})
	default:
		// Compensated (payment failed after reservation) or an unexpected
		// terminal state — the UI's contract only has confirmed/waitlisted,
		// so anything else surfaces as the payment failure envelope.
		writeEnvelope(w, http.StatusServiceUnavailable, msgPaymentFail, recoveryPaymentFail)
	}
}

func validRailWalletMethod(paymentMethodID string) bool {
	switch strings.TrimSpace(paymentMethodID) {
	case railWalletMethodPrimary, "wallet-primary":
		return true
	default:
		return false
	}
}

func (g *Gateway) writeBookError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, token.ErrInvalidToken), errors.Is(err, token.ErrExpiredToken), errors.Is(err, token.ErrSpentToken):
		writeEnvelope(w, http.StatusUnauthorized, msgReArm, recoveryReArm)
	case errors.Is(err, booking.ErrChartFrozen):
		writeEnvelope(w, http.StatusConflict, msgChartFrozen, recoverySoldOut)
	case errors.Is(err, booking.ErrAdmissionPending):
		w.Header().Set("Retry-After", "1")
		writeEnvelope(w, http.StatusServiceUnavailable, msgQueuePending, recoveryQueuePending)
	case errors.Is(err, booking.ErrSoldOut), errors.Is(err, booking.ErrOriginBudgetExhausted):
		writeEnvelope(w, http.StatusConflict, msgSoldOut, recoverySoldOut)
	case errors.Is(err, booking.ErrBusy):
		w.Header().Set("Retry-After", "1")
		writeEnvelope(w, http.StatusServiceUnavailable, "The booking queue is catching its breath.", "Try again in a moment.")
	default:
		writeEnvelope(w, http.StatusServiceUnavailable, msgPaymentFail, recoveryPaymentFail)
	}
}

func (g *Gateway) writeWalletError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, accounts.ErrInsufficientFunds):
		writeEnvelope(w, http.StatusConflict, msgInsufficientFunds, recoveryInsufficientFunds)
	case errors.Is(err, accounts.ErrWalletNotFound):
		writeEnvelope(w, http.StatusBadRequest, msgPaymentMethodRequired, recoveryPaymentMethodSetup)
	case errors.Is(err, accounts.ErrIdempotencyConflict), errors.Is(err, accounts.ErrHoldExpired), errors.Is(err, accounts.ErrHoldCaptured), errors.Is(err, accounts.ErrHoldReleased):
		writeEnvelope(w, http.StatusServiceUnavailable, msgPaymentFail, recoveryPaymentFail)
	default:
		writeEnvelope(w, http.StatusServiceUnavailable, msgPaymentFail, recoveryPaymentFail)
	}
}

type pnrPassengerJSON struct {
	Name string `json:"name"`
	Type string `json:"type"`
	Fare int    `json:"fare"`
}

type pnrResponse struct {
	PNR              string             `json:"pnr"`
	TrainID          string             `json:"trainId"`
	TrainName        string             `json:"trainName"`
	TrainNumber      string             `json:"trainNumber"`
	ClassCode        string             `json:"classCode"`
	Quota            string             `json:"quota"`
	Date             string             `json:"date"`
	From             string             `json:"from"`
	To               string             `json:"to"`
	Departure        string             `json:"departure"`
	Arrival          string             `json:"arrival"`
	Status           string             `json:"status"`
	Coach            string             `json:"coach"`
	Berth            int                `json:"berth"`
	Passengers       []pnrPassengerJSON `json:"passengers"`
	Fare             int                `json:"fare"`
	BookedAt         int64              `json:"bookedAt"`
	WaitlistPosition int                `json:"waitlistPosition,omitempty"`
}

func (g *Gateway) handlePNR(w http.ResponseWriter, r *http.Request) {
	applyLatency(r)

	pnr := r.PathValue("pnr")
	record, ok := g.loadPNR(r.Context(), pnr)
	if !ok {
		writeEnvelope(w, http.StatusNotFound, msgPnrNotFound, recoveryPnrNotFound)
		return
	}

	ticket, ticketErr, found := g.revamp.Get(record.IdemKey)
	if !found || ticketErr != nil {
		writeEnvelope(w, http.StatusNotFound, msgPnrNotFound, recoveryPnrNotFound)
		return
	}

	profile, ok := g.byNumber[record.TrainNumber]
	if !ok {
		writeEnvelope(w, http.StatusNotFound, msgPnrNotFound, recoveryPnrNotFound)
		return
	}

	fromIdx, err := profile.StopIndex(profile.FromCode)
	if err != nil {
		writeEnvelope(w, http.StatusNotFound, msgPnrNotFound, recoveryPnrNotFound)
		return
	}
	toIdx, err := profile.StopIndex(profile.ToCode)
	if err != nil {
		writeEnvelope(w, http.StatusNotFound, msgPnrNotFound, recoveryPnrNotFound)
		return
	}
	fromStop := profile.Stops[fromIdx]
	toStop := profile.Stops[toIdx]

	status := "waitlisted"
	coach := ""
	berth := 0
	if ticket.Status == booking.StatusConfirmed {
		status = "confirmed"
		if c, s, coachErr := profile.CoachFor(record.ClassCode, ticket.Berth); coachErr == nil {
			coach, berth = c, s
		}
	}

	passengers := make([]pnrPassengerJSON, 0, len(record.Passengers))
	for _, p := range record.Passengers {
		passengers = append(passengers, pnrPassengerJSON{Name: p.Name, Type: p.Type, Fare: record.FarePerPassenger})
	}

	resp := pnrResponse{
		PNR:         pnr,
		TrainID:     profile.Number,
		TrainName:   strings.ToUpper(profile.Name),
		TrainNumber: profile.Number,
		ClassCode:   record.ClassCode,
		Quota:       record.Quota,
		Date:        record.Date,
		From:        strings.ToUpper(fromStop.Name),
		To:          strings.ToUpper(toStop.Name),
		Departure:   fromStop.Time,
		Arrival:     toStop.Time,
		Status:      status,
		Coach:       coach,
		Berth:       berth,
		Passengers:  passengers,
		Fare:        record.FarePerPassenger * len(record.Passengers),
		BookedAt:    record.BookedAt,
	}
	if status == "waitlisted" {
		resp.WaitlistPosition = ticket.WaitlistPosition
	}
	writeJSON(w, http.StatusOK, resp)
}
