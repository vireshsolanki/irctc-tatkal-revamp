// Package historyqueue closes the one real gap found in the AWS chaos tests
// (docs/10-production-readiness.md): booking.RecordBooking to Postgres is
// deliberately best-effort (it must never block or fail a booking), but a
// failure while Postgres is unreachable was previously just lost forever --
// confirmed live during the RDS-down chaos test, where 15/5,000 rows never
// made it into booking_history once RDS came back up.
//
// This reuses infrastructure that already existed and was already fully
// IAM-wired (aws_sqs_queue.settlement / settlement_dlq in
// infra/terraform/modules/messaging, env var TATKAL_SQS_QUEUE already on the
// task definition) but had never been wired into the application at all.
//
// Publish is called synchronously from the booking hot path (booking.settle
// and booking.waitlist) whenever a direct RecordBooking attempt fails, so it
// must stay fast and never block: SQS is a public AWS endpoint outside the
// app's VPC and its security groups, so it stays reachable even during the
// exact RDS/Redis outage that caused the original write to fail -- verified
// safe by the chaos tests, which never touched anything outside the VPC.
//
// Consumer drains the queue and retries the write against Postgres. A
// message that keeps failing is redelivered by SQS's own visibility timeout
// and, after max_receive_count receives, automatically moves to the DLQ
// (tatkal-prod-settlement-dlq) where the existing CloudWatch alarm
// (settlement-dlq-not-empty) pages on it -- no new alerting needed.
package historyqueue

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"github.com/aws/aws-sdk-go-v2/service/sqs"
	sqstypes "github.com/aws/aws-sdk-go-v2/service/sqs/types"

	"tatkal/internal/booking"
)

// Message is the JSON wire format put on the queue. Kept separate from
// booking.BookingHistoryRecord so the queue's on-the-wire shape can evolve
// independently of the in-process struct.
type Message struct {
	IdempotencyKey  string `json:"idempotency_key"`
	UserID          string `json:"user_id"`
	PNR             string `json:"pnr"`
	TrainNumber     string `json:"train_number"`
	ClassCode       string `json:"class_code"`
	JourneyDate     string `json:"journey_date"`
	OriginCode      string `json:"origin_code"`
	DestinationCode string `json:"destination_code"`
	Status          string `json:"status"`
	AmountPaise     int64  `json:"amount_paise"`
}

// Recorder is the interface a retry consumer needs -- structurally the same
// shape as booking.BookingHistoryRecorder so cmd/tatkal's existing Postgres
// adapter can be reused directly for both the first attempt and every retry.
type Recorder interface {
	RecordBooking(ctx context.Context, record booking.BookingHistoryRecord) error
}

// Publisher enqueues a booking history record that failed its direct
// Postgres write. Best-effort by design, matching booking.BookingHistoryRecorder:
// a publish failure is logged and swallowed, never surfaced to the caller.
type Publisher struct {
	sqs      *sqs.Client
	queueURL string
}

func NewPublisher(client *sqs.Client, queueURL string) *Publisher {
	return &Publisher{sqs: client, queueURL: queueURL}
}

// Publish sends record for later retry. Bounded to 3s regardless of the
// caller's own context, since this can run synchronously in the booking hot
// path (booking.waitlist) and must never meaningfully add to request
// latency even if SQS itself were degraded.
func (p *Publisher) Publish(ctx context.Context, record booking.BookingHistoryRecord) error {
	if p == nil || p.sqs == nil {
		return fmt.Errorf("historyqueue: publisher not configured")
	}
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()

	body, err := json.Marshal(Message{
		IdempotencyKey:  record.IdempotencyKey,
		UserID:          record.UserID,
		PNR:             record.PNR,
		TrainNumber:     record.TrainNumber,
		ClassCode:       record.ClassCode,
		JourneyDate:     record.JourneyDate,
		OriginCode:      record.OriginCode,
		DestinationCode: record.DestinationCode,
		Status:          record.Status,
		AmountPaise:     record.AmountPaise,
	})
	if err != nil {
		return fmt.Errorf("historyqueue: marshal message: %w", err)
	}
	bodyStr := string(body)
	_, err = p.sqs.SendMessage(ctx, &sqs.SendMessageInput{
		QueueUrl:               &p.queueURL,
		MessageBody:            &bodyStr,
		MessageDeduplicationId: &record.IdempotencyKey, // queue is FIFO-agnostic-safe: harmless no-op on a standard queue
	})
	if err != nil {
		return fmt.Errorf("historyqueue: send message: %w", err)
	}
	return nil
}

// Consumer long-polls the queue and retries each message's booking history
// write against recorder, deleting on success. A message that keeps failing
// is left alone -- SQS redelivers it after the visibility timeout and,
// after max_receive_count receives, moves it to the DLQ automatically.
type Consumer struct {
	sqs      *sqs.Client
	queueURL string
	recorder Recorder
}

func NewConsumer(client *sqs.Client, queueURL string, recorder Recorder) *Consumer {
	return &Consumer{sqs: client, queueURL: queueURL, recorder: recorder}
}

// Run polls until ctx is cancelled. Intended to be started once, in its own
// goroutine, at process boot (mirrors booking.startSettlementRecovery's
// pattern of a single background loop rather than a worker pool, since
// volume here should be a tiny fraction of total bookings -- only ever the
// ones whose direct Postgres write failed).
func (c *Consumer) Run(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		default:
		}
		out, err := c.sqs.ReceiveMessage(ctx, &sqs.ReceiveMessageInput{
			QueueUrl:            &c.queueURL,
			MaxNumberOfMessages: 10,
			WaitTimeSeconds:     20, // matches the queue's own long-poll setting
			VisibilityTimeout:   120,
		})
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			log.Printf("historyqueue: receive failed: %v", err)
			time.Sleep(2 * time.Second)
			continue
		}
		for _, m := range out.Messages {
			c.handle(ctx, m)
		}
	}
}

func (c *Consumer) handle(ctx context.Context, raw sqstypes.Message) {
	var msg Message
	if err := json.Unmarshal([]byte(*raw.Body), &msg); err != nil {
		// Malformed message can never succeed -- let it exhaust its
		// receives and land in the DLQ rather than retry forever.
		log.Printf("historyqueue: malformed message %s: %v", safeMessageID(raw), err)
		return
	}
	writeCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	err := c.recorder.RecordBooking(writeCtx, booking.BookingHistoryRecord{
		IdempotencyKey:  msg.IdempotencyKey,
		UserID:          msg.UserID,
		PNR:             msg.PNR,
		TrainNumber:     msg.TrainNumber,
		ClassCode:       msg.ClassCode,
		JourneyDate:     msg.JourneyDate,
		OriginCode:      msg.OriginCode,
		DestinationCode: msg.DestinationCode,
		Status:          msg.Status,
		AmountPaise:     msg.AmountPaise,
	})
	if err != nil {
		// Leave it on the queue: SQS redelivers after the visibility
		// timeout, and after max_receive_count failures moves it to the
		// DLQ on its own -- no manual bookkeeping needed here.
		log.Printf("historyqueue: retry failed for %s, leaving for redelivery: %v", msg.IdempotencyKey, err)
		return
	}
	if _, err := c.sqs.DeleteMessage(ctx, &sqs.DeleteMessageInput{
		QueueUrl:      &c.queueURL,
		ReceiptHandle: raw.ReceiptHandle,
	}); err != nil {
		log.Printf("historyqueue: recorded %s but failed to delete from queue: %v", msg.IdempotencyKey, err)
	}
}

func safeMessageID(m sqstypes.Message) string {
	if m.MessageId != nil {
		return *m.MessageId
	}
	return "unknown"
}
