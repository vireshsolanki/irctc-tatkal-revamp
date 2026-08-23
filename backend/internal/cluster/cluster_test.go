package cluster

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"tatkal/internal/booking"
	"tatkal/internal/inventory"
	"tatkal/internal/token"
)

func TestReplicateAndFailover(t *testing.T) {
	t.Parallel()

	trains, err := inventory.LoadDir(filepath.Join("..", "..", "testdata", "trains"))
	if err != nil {
		t.Fatalf("LoadDir() error = %v", err)
	}

	cluster, err := New(trains, Options{
		BaseDir:   t.TempDir(),
		NodeNames: []string{"leader", "follower"},
		TokenKey:  "secret",
	})
	if err != nil {
		t.Fatalf("New() error = %v", err)
	}

	now := time.Now().UTC()
	leader := cluster.Leader()
	bookingToken, err := leader.Tokens.Issue(token.Claims{
		Subject:     "user-1",
		ClassCode:   "SL",
		Entitlement: 1,
		ExpiresAt:   now.Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("Issue() error = %v", err)
	}

	ticket, err := leader.Revamp.Book(context.Background(), booking.Request{
		TrainNumber:     "12001",
		ClassCode:       "SL",
		OriginCode:      "NDLS",
		DestinationCode: "ALD",
		JourneyDate:     now,
		UserID:          "user-1",
		AmountPaise:     1000,
		IdempotencyKey:  "idem-1",
		BookingToken:    bookingToken,
	})
	if err != nil {
		t.Fatalf("Book() error = %v", err)
	}
	if _, err := leader.Revamp.Wait(context.Background(), ticket.IdempotencyKey); err != nil {
		t.Fatalf("Wait() error = %v", err)
	}

	if err := cluster.ReplicateAll(); err != nil {
		t.Fatalf("ReplicateAll() error = %v", err)
	}

	status := cluster.Status()
	if status.Leader != "leader" || len(status.Nodes) != 2 {
		t.Fatalf("unexpected cluster status: %+v", status)
	}

	leaderAvail, err := cluster.Leader().Registry.Availability("12001", "SL", "NDLS", "ALD", now)
	if err != nil {
		t.Fatalf("leader availability error = %v", err)
	}
	followerNode := status.Nodes[1].Name
	if followerNode == "leader" {
		followerNode = status.Nodes[0].Name
	}
	if err := cluster.Failover(followerNode); err != nil {
		t.Fatalf("Failover() error = %v", err)
	}
	followerAvail, err := cluster.Leader().Registry.Availability("12001", "SL", "NDLS", "ALD", now)
	if err != nil {
		t.Fatalf("follower availability error = %v", err)
	}
	if followerAvail != leaderAvail {
		t.Fatalf("follower availability = %d, want %d", followerAvail, leaderAvail)
	}
}
