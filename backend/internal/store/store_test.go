package store

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	ddbtypes "github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	s3types "github.com/aws/aws-sdk-go-v2/service/s3/types"
)

type storeHarness struct {
	store       Store
	loadLedger  func(context.Context, string) ([]LedgerEntry, error)
	description string
}

func TestStoreContractMemory(t *testing.T) {
	t.Parallel()
	store := NewMemoryStore()
	runStoreContractSuite(t, storeHarness{
		store: store,
		loadLedger: func(_ context.Context, key string) ([]LedgerEntry, error) {
			store.mu.Lock()
			defer store.mu.Unlock()
			var entries []LedgerEntry
			for _, entry := range store.ledger {
				if entry.IdempotencyKey == key {
					entries = append(entries, entry)
				}
			}
			return entries, nil
		},
		description: "memory",
	})
}

func TestStoreContractLocalStack(t *testing.T) {
	harness, err := newLocalStackHarness(context.Background())
	if err != nil {
		t.Skipf("LocalStack unavailable: %v", err)
	}
	runStoreContractSuite(t, harness)
}

func runStoreContractSuite(t *testing.T, harness storeHarness) {
	t.Helper()

	ctx := context.Background()
	spec := ShardSpec{
		Key:         "12001|2026-08-24|SL",
		TrainNumber: "12001",
		ClassCode:   "SL",
		JourneyDate: "2026-08-24",
		Berths:      2,
		Legs:        4,
	}
	if err := harness.store.EnsureShard(ctx, spec); err != nil {
		t.Fatalf("%s EnsureShard() error = %v", harness.description, err)
	}

	t.Run("ClaimIdempotencyRace", func(t *testing.T) {
		var wins atomic.Int32
		var wg sync.WaitGroup
		for i := 0; i < 32; i++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				record, claimed, err := harness.store.ClaimIdempotency(ctx, "idem-race", time.Minute, IdempotencyRecord{
					Status: "pending",
				})
				if err != nil {
					t.Errorf("ClaimIdempotency() error = %v", err)
					return
				}
				if record.Key != "idem-race" {
					t.Errorf("ClaimIdempotency() key = %q, want idem-race", record.Key)
				}
				if claimed {
					wins.Add(1)
				}
			}()
		}
		wg.Wait()
		if got := wins.Load(); got != 1 {
			t.Fatalf("ClaimIdempotency() claimed count = %d, want 1", got)
		}
	})

	t.Run("IdempotencyTTLExpiry", func(t *testing.T) {
		_, claimed, err := harness.store.ClaimIdempotency(ctx, "idem-expiry", 50*time.Millisecond, IdempotencyRecord{
			Status: "pending",
		})
		if err != nil {
			t.Fatalf("ClaimIdempotency() error = %v", err)
		}
		if !claimed {
			t.Fatal("ClaimIdempotency() claimed = false, want true")
		}
		time.Sleep(80 * time.Millisecond)
		if _, ok, err := harness.store.GetIdempotency(ctx, "idem-expiry"); err != nil {
			t.Fatalf("GetIdempotency() error = %v", err)
		} else if ok {
			t.Fatal("GetIdempotency() ok = true after expiry, want false")
		}
		_, claimed, err = harness.store.ClaimIdempotency(ctx, "idem-expiry", time.Minute, IdempotencyRecord{
			Status: "pending",
		})
		if err != nil {
			t.Fatalf("ClaimIdempotency() after expiry error = %v", err)
		}
		if !claimed {
			t.Fatal("ClaimIdempotency() after expiry claimed = false, want true")
		}
	})

	t.Run("ListIdempotencyByStatusFiltersExpired", func(t *testing.T) {
		pendingPayload := []byte(`{"ticket":{"status":"pending_payment"}}`)
		if _, claimed, err := harness.store.ClaimIdempotency(ctx, "idem-pending-list", time.Minute, IdempotencyRecord{
			Status:  "pending_payment",
			Payload: pendingPayload,
		}); err != nil {
			t.Fatalf("ClaimIdempotency(pending) error = %v", err)
		} else if !claimed {
			t.Fatal("ClaimIdempotency(pending) claimed = false, want true")
		}
		if _, claimed, err := harness.store.ClaimIdempotency(ctx, "idem-confirmed-list", time.Minute, IdempotencyRecord{
			Status: "confirmed",
		}); err != nil {
			t.Fatalf("ClaimIdempotency(confirmed) error = %v", err)
		} else if !claimed {
			t.Fatal("ClaimIdempotency(confirmed) claimed = false, want true")
		}
		if _, claimed, err := harness.store.ClaimIdempotency(ctx, "idem-expired-list", 50*time.Millisecond, IdempotencyRecord{
			Status:  "pending_payment",
			Payload: pendingPayload,
		}); err != nil {
			t.Fatalf("ClaimIdempotency(expired) error = %v", err)
		} else if !claimed {
			t.Fatal("ClaimIdempotency(expired) claimed = false, want true")
		}
		time.Sleep(80 * time.Millisecond)

		records, err := harness.store.ListIdempotencyByStatus(ctx, "pending_payment", 16)
		if err != nil {
			t.Fatalf("ListIdempotencyByStatus() error = %v", err)
		}
		if len(records) == 0 {
			t.Fatal("ListIdempotencyByStatus() returned 0 rows, want pending row")
		}
		for _, record := range records {
			if record.Status != "pending_payment" {
				t.Fatalf("ListIdempotencyByStatus() status = %q, want pending_payment", record.Status)
			}
			if record.Key == "idem-expired-list" {
				t.Fatal("ListIdempotencyByStatus() returned expired row")
			}
		}
	})

	t.Run("ConditionalCheckFailedReturnsCurrentState", func(t *testing.T) {
		first, err := harness.store.TryReserve(ctx, ReserveRequest{
			ShardKey:          spec.Key,
			Berth:             0,
			Mask:              0b0011,
			ExpectedOccupancy: 0,
		})
		if err != nil {
			t.Fatalf("TryReserve() first error = %v", err)
		}
		if !first.Committed {
			t.Fatal("TryReserve() first committed = false, want true")
		}

		second, err := harness.store.TryReserve(ctx, ReserveRequest{
			ShardKey:          spec.Key,
			Berth:             0,
			Mask:              0b0100,
			ExpectedOccupancy: 0,
		})
		if err != nil {
			t.Fatalf("TryReserve() stale error = %v", err)
		}
		if second.Committed {
			t.Fatal("TryReserve() stale committed = true, want false")
		}
		if second.Occupancy != first.Occupancy {
			t.Fatalf("TryReserve() stale occupancy = %b, want %b", second.Occupancy, first.Occupancy)
		}
	})

	t.Run("LedgerAppendOrdering", func(t *testing.T) {
		entries := []LedgerEntry{
			{ID: "1", IdempotencyKey: "idem-ledger", Type: "allocation", AmountPaise: 1000, At: time.Date(2026, time.August, 24, 10, 0, 0, 0, time.UTC)},
			{ID: "2", IdempotencyKey: "idem-ledger", Type: "allocation", AmountPaise: 1000, At: time.Date(2026, time.August, 24, 10, 0, 0, int(time.Millisecond), time.UTC)},
			{ID: "3", IdempotencyKey: "idem-ledger", Type: "settlement", AmountPaise: 1000, At: time.Date(2026, time.August, 24, 10, 0, 0, 2*int(time.Millisecond), time.UTC)},
		}
		for _, entry := range entries {
			if err := harness.store.AppendLedger(ctx, entry); err != nil {
				t.Fatalf("AppendLedger(%s) error = %v", entry.ID, err)
			}
		}
		got, err := harness.loadLedger(ctx, "idem-ledger")
		if err != nil {
			t.Fatalf("loadLedger() error = %v", err)
		}
		if len(got) != len(entries) {
			t.Fatalf("len(loadLedger()) = %d, want %d", len(got), len(entries))
		}
		for i := range entries {
			if got[i].ID != entries[i].ID {
				t.Fatalf("loadLedger()[%d].ID = %q, want %q", i, got[i].ID, entries[i].ID)
			}
		}
	})

	t.Run("NextSequenceUniqueUnderConcurrency", func(t *testing.T) {
		const workers = 32
		const perWorker = 8

		values := make(chan int64, workers*perWorker)
		var wg sync.WaitGroup
		for i := 0; i < workers; i++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				for j := 0; j < perWorker; j++ {
					next, err := harness.store.NextSequence(ctx, "pnr")
					if err != nil {
						t.Errorf("NextSequence() error = %v", err)
						return
					}
					values <- next
				}
			}()
		}
		wg.Wait()
		close(values)

		seen := make(map[int64]struct{}, workers*perWorker)
		for value := range values {
			if _, ok := seen[value]; ok {
				t.Fatalf("duplicate sequence value %d", value)
			}
			seen[value] = struct{}{}
		}
		want := workers * perWorker
		if len(seen) != want {
			t.Fatalf("unique sequence count = %d, want %d", len(seen), want)
		}
		for i := 1; i <= want; i++ {
			if _, ok := seen[int64(i)]; !ok {
				t.Fatalf("sequence value %d missing", i)
			}
		}
	})

	t.Run("PNRRoundTrip", func(t *testing.T) {
		record := PNRRecord{
			PNR:            "PNR0000000042",
			IdempotencyKey: "idem-pnr-42",
			Payload:        []byte(`{"fare":615}`),
			UpdatedAt:      time.Date(2026, time.August, 27, 10, 0, 0, 0, time.UTC),
		}
		if err := harness.store.SavePNR(ctx, record); err != nil {
			t.Fatalf("SavePNR() error = %v", err)
		}
		got, ok, err := harness.store.GetPNR(ctx, record.PNR)
		if err != nil {
			t.Fatalf("GetPNR() error = %v", err)
		}
		if !ok {
			t.Fatal("GetPNR() ok = false, want true")
		}
		if got.PNR != record.PNR || got.IdempotencyKey != record.IdempotencyKey || string(got.Payload) != string(record.Payload) {
			t.Fatalf("GetPNR() = %+v, want %+v", got, record)
		}
	})

	t.Run("SnapshotRoundTrip", func(t *testing.T) {
		snapshot := Snapshot{
			ShardKey:  spec.Key,
			Sequence:  7,
			CreatedAt: time.Date(2026, time.August, 24, 10, 0, 0, 0, time.UTC),
			Occupancy: []uint64{0b0011, 0b1100},
			Frozen:    true,
		}
		if err := harness.store.SaveSnapshot(ctx, snapshot); err != nil {
			t.Fatalf("SaveSnapshot() error = %v", err)
		}
		got, ok, err := harness.store.LoadSnapshot(ctx, spec)
		if err != nil {
			t.Fatalf("LoadSnapshot() error = %v", err)
		}
		if !ok {
			t.Fatal("LoadSnapshot() ok = false, want true")
		}
		if got.Sequence != snapshot.Sequence || got.Frozen != snapshot.Frozen || !slices.Equal(got.Occupancy, snapshot.Occupancy) {
			t.Fatalf("LoadSnapshot() = %+v, want %+v", got, snapshot)
		}
	})
}

func newLocalStackHarness(ctx context.Context) (storeHarness, error) {
	endpoint := os.Getenv("STORE_TEST_LOCALSTACK_URL")
	if endpoint == "" {
		endpoint = "http://127.0.0.1:4566"
	}
	resp, err := http.Get(endpoint + "/_localstack/health")
	if err != nil {
		return storeHarness{}, err
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return storeHarness{}, fmt.Errorf("health status %d", resp.StatusCode)
	}

	cfg, err := config.LoadDefaultConfig(
		ctx,
		config.WithRegion("ap-south-1"),
		config.WithCredentialsProvider(credentials.NewStaticCredentialsProvider("test", "test", "")),
	)
	if err != nil {
		return storeHarness{}, err
	}
	ddbClient := dynamodb.NewFromConfig(cfg, func(o *dynamodb.Options) {
		o.BaseEndpoint = aws.String(endpoint)
	})
	s3Client := s3.NewFromConfig(cfg, func(o *s3.Options) {
		o.BaseEndpoint = aws.String(endpoint)
		o.UsePathStyle = true
	})

	suffix := fmt.Sprintf("%d", time.Now().UnixNano())
	tableName := "tatkal-store-test-" + suffix
	bucketName := "tatkal-store-test-" + suffix

	_, err = s3Client.CreateBucket(ctx, &s3.CreateBucketInput{
		Bucket: aws.String(bucketName),
		CreateBucketConfiguration: &s3types.CreateBucketConfiguration{
			LocationConstraint: s3types.BucketLocationConstraintApSouth1,
		},
	})
	if err != nil {
		return storeHarness{}, err
	}
	_, err = ddbClient.CreateTable(ctx, &dynamodb.CreateTableInput{
		TableName: aws.String(tableName),
		AttributeDefinitions: []ddbtypes.AttributeDefinition{
			{AttributeName: aws.String("PK"), AttributeType: ddbtypes.ScalarAttributeTypeS},
			{AttributeName: aws.String("SK"), AttributeType: ddbtypes.ScalarAttributeTypeS},
		},
		KeySchema: []ddbtypes.KeySchemaElement{
			{AttributeName: aws.String("PK"), KeyType: ddbtypes.KeyTypeHash},
			{AttributeName: aws.String("SK"), KeyType: ddbtypes.KeyTypeRange},
		},
		BillingMode: ddbtypes.BillingModePayPerRequest,
	})
	if err != nil {
		return storeHarness{}, err
	}
	waiter := dynamodb.NewTableExistsWaiter(ddbClient)
	if err := waiter.Wait(ctx, &dynamodb.DescribeTableInput{TableName: aws.String(tableName)}, 30*time.Second); err != nil {
		return storeHarness{}, err
	}

	store, err := NewDynamoDBStore(ctx, DynamoDBConfig{
		Region:         "ap-south-1",
		EndpointURL:    endpoint,
		TableName:      tableName,
		SnapshotBucket: bucketName,
	})
	if err != nil {
		return storeHarness{}, err
	}

	dynamoStore := store
	return storeHarness{
		store:       dynamoStore,
		description: "localstack",
		loadLedger: func(ctx context.Context, key string) ([]LedgerEntry, error) {
			out, err := dynamoStore.ddb.Query(ctx, &dynamodb.QueryInput{
				TableName:              aws.String(tableName),
				KeyConditionExpression: aws.String("PK = :pk"),
				ExpressionAttributeValues: map[string]ddbtypes.AttributeValue{
					":pk": &ddbtypes.AttributeValueMemberS{Value: ledgerPK(key)},
				},
			})
			if err != nil {
				return nil, err
			}
			entries := make([]LedgerEntry, 0, len(out.Items))
			for _, item := range out.Items {
				entries = append(entries, LedgerEntry{
					ID:             parseString(item["id"]),
					IdempotencyKey: parseString(item["idempotencyKey"]),
					PNR:            parseString(item["pnr"]),
					Type:           parseString(item["type"]),
					AmountPaise:    parseInt(item["amountPaise"]),
					At:             mustParseRFC3339Nano(parseString(item["at"])),
				})
			}
			return entries, nil
		},
	}, nil
}

func mustParseRFC3339Nano(value string) time.Time {
	parsed, err := time.Parse(time.RFC3339Nano, value)
	if err != nil {
		panic(err)
	}
	return parsed
}
