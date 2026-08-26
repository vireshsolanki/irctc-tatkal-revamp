package gateway

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"tatkal/internal/booking"
	"tatkal/internal/token"
)

const quotaTatkal = "Tatkal"

const (
	msgPaymentFail      = "The payment handoff did not finish."
	recoveryPaymentFail = "Your passengers and preferences are still saved."

	msgReArm      = "This booking could not be verified."
	recoveryReArm = "Re-open the Ready Room to re-arm, then try again."

	msgSoldOut      = "Seats for this train were taken at confirm time."
	recoverySoldOut = "Pick another day or class — your passengers stay saved."

	msgChartFrozen = "Booking for this train and date has closed."

	msgPnrNotFound      = "This PNR could not be found."
	recoveryPnrNotFound = "Check the number or make a new booking."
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
	idemKey          string
	passengers       []passengerJSON
	quota            string
	farePerPassenger int
	bookedAt         int64
	trainNumber      string
	classCode        string
	date             string
}

func (g *Gateway) storePNR(pnr string, record pnrRecord) {
	g.pnrIndex.Store(pnr, record)
}

func (g *Gateway) loadPNR(pnr string) (pnrRecord, bool) {
	value, ok := g.pnrIndex.Load(pnr)
	if !ok {
		return pnrRecord{}, false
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

	claims, err := g.tokens.Verify(req.Token, g.now())
	if err != nil {
		writeEnvelope(w, http.StatusUnauthorized, msgReArm, recoveryReArm)
		return
	}

	admission := g.revamp.Admission()
	if admission == nil || !admission.VerifyProof(req.Token, req.IdempotencyKey, req.Proof) {
		writeEnvelope(w, http.StatusUnauthorized, msgReArm, recoveryReArm)
		return
	}

	autoWaitlist := true
	if req.AutoWaitlist != nil {
		autoWaitlist = *req.AutoWaitlist
	}

	bookingReq := booking.Request{
		TrainNumber:     profile.Number,
		ClassCode:       class.Code,
		OriginCode:      profile.FromCode,
		DestinationCode: profile.ToCode,
		JourneyDate:     journeyDate,
		UserID:          claims.Subject,
		AmountPaise:     int64(req.FarePerPassenger) * 100 * int64(len(req.Passengers)),
		IdempotencyKey:  req.IdempotencyKey,
		BookingToken:    req.Token,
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

	switch ticket.Status {
	case booking.StatusConfirmed:
		coach, seat, coachErr := profile.CoachFor(class.Code, ticket.Berth)
		if coachErr != nil {
			writeEnvelope(w, http.StatusServiceUnavailable, msgPaymentFail, recoveryPaymentFail)
			return
		}
		g.storePNR(ticket.PNR, pnrRecord{
			idemKey:          req.IdempotencyKey,
			passengers:       req.Passengers,
			quota:            quotaTatkal,
			farePerPassenger: req.FarePerPassenger,
			bookedAt:         bookedAt,
			trainNumber:      profile.Number,
			classCode:        class.Code,
			date:             req.Date,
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
		g.storePNR(ticket.PNR, pnrRecord{
			idemKey:          req.IdempotencyKey,
			passengers:       req.Passengers,
			quota:            quotaTatkal,
			farePerPassenger: req.FarePerPassenger,
			bookedAt:         bookedAt,
			trainNumber:      profile.Number,
			classCode:        class.Code,
			date:             req.Date,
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

func (g *Gateway) writeBookError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, token.ErrInvalidToken), errors.Is(err, token.ErrExpiredToken), errors.Is(err, token.ErrSpentToken):
		writeEnvelope(w, http.StatusUnauthorized, msgReArm, recoveryReArm)
	case errors.Is(err, booking.ErrChartFrozen):
		writeEnvelope(w, http.StatusConflict, msgChartFrozen, recoverySoldOut)
	case errors.Is(err, booking.ErrSoldOut), errors.Is(err, booking.ErrOriginBudgetExhausted), errors.Is(err, booking.ErrAdmissionPending):
		writeEnvelope(w, http.StatusConflict, msgSoldOut, recoverySoldOut)
	case errors.Is(err, booking.ErrBusy):
		w.Header().Set("Retry-After", "1")
		writeEnvelope(w, http.StatusServiceUnavailable, "The booking queue is catching its breath.", "Try again in a moment.")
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
	record, ok := g.loadPNR(pnr)
	if !ok {
		writeEnvelope(w, http.StatusNotFound, msgPnrNotFound, recoveryPnrNotFound)
		return
	}

	ticket, ticketErr, found := g.revamp.Get(record.idemKey)
	if !found || ticketErr != nil {
		writeEnvelope(w, http.StatusNotFound, msgPnrNotFound, recoveryPnrNotFound)
		return
	}

	profile, ok := g.byNumber[record.trainNumber]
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
		if c, s, coachErr := profile.CoachFor(record.classCode, ticket.Berth); coachErr == nil {
			coach, berth = c, s
		}
	}

	passengers := make([]pnrPassengerJSON, 0, len(record.passengers))
	for _, p := range record.passengers {
		passengers = append(passengers, pnrPassengerJSON{Name: p.Name, Type: p.Type, Fare: record.farePerPassenger})
	}

	resp := pnrResponse{
		PNR:         pnr,
		TrainID:     profile.Number,
		TrainName:   strings.ToUpper(profile.Name),
		TrainNumber: profile.Number,
		ClassCode:   record.classCode,
		Quota:       record.quota,
		Date:        record.date,
		From:        strings.ToUpper(fromStop.Name),
		To:          strings.ToUpper(toStop.Name),
		Departure:   fromStop.Time,
		Arrival:     toStop.Time,
		Status:      status,
		Coach:       coach,
		Berth:       berth,
		Passengers:  passengers,
		Fare:        record.farePerPassenger * len(record.passengers),
		BookedAt:    record.bookedAt,
	}
	if status == "waitlisted" {
		resp.WaitlistPosition = ticket.WaitlistPosition
	}
	writeJSON(w, http.StatusOK, resp)
}
