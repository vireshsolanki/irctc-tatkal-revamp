package booking

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	ddbtypes "github.com/aws/aws-sdk-go-v2/service/dynamodb/types"

	"tatkal/internal/inventory"
	"tatkal/internal/metrics"
	"tatkal/internal/payment"
	"tatkal/internal/store"
	"tatkal/internal/token"
)

func TestRevampServiceSharedDynamoDBStoreAcrossReplicas(t *testing.T) {
	ctx := context.Background()
	endpoint := stringsTrimSpaceOr(os.Getenv("BOOKING_TEST_LOCALSTACK_URL"), "http://127.0.0.1:4566")
	resp, err := http.Get(endpoint + "/_localstack/health")
	if err != nil {
		t.Skipf("LocalStack unavailable: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Skipf("LocalStack health status = %d", resp.StatusCode)
	}

	cfg, err := config.LoadDefaultConfig(
		ctx,
		config.WithRegion("ap-south-1"),
		config.WithCredentialsProvider(credentials.NewStaticCredentialsProvider("test", "test", "")),
	)
	if err != nil {
		t.Fatalf("config.LoadDefaultConfig() error = %v", err)
	}
	ddbClient := dynamodb.NewFromConfig(cfg, func(o *dynamodb.Options) {
		o.BaseEndpoint = aws.String(endpoint)
	})

	tableName := fmt.Sprintf("tatkal-booking-replica-test-%d", time.Now().UnixNano())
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
		t.Fatalf("CreateTable() error = %v", err)
	}
	waiter := dynamodb.NewTableExistsWaiter(ddbClient)
	if err := waiter.Wait(ctx, &dynamodb.DescribeTableInput{TableName: aws.String(tableName)}, 30*time.Second); err != nil {
		t.Fatalf("TableExistsWaiter.Wait() error = %v", err)
	}

	store1, err := store.NewDynamoDBStore(ctx, store.DynamoDBConfig{
		Region:      "ap-south-1",
		EndpointURL: endpoint,
		TableName:   tableName,
	})
	if err != nil {
		t.Fatalf("NewDynamoDBStore(store1) error = %v", err)
	}
	store2, err := store.NewDynamoDBStore(ctx, store.DynamoDBConfig{
		Region:      "ap-south-1",
		EndpointURL: endpoint,
		TableName:   tableName,
	})
	if err != nil {
		t.Fatalf("NewDynamoDBStore(store2) error = %v", err)
	}

	train := TrainProfileForTest()
	registry1, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{Store: store1, SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry(registry1) error = %v", err)
	}
	registry2, err := NewInventoryRegistry([]inventory.TrainProfile{train}, RegistryOptions{Store: store2, SnapshotEvery: 1})
	if err != nil {
		t.Fatalf("NewInventoryRegistry(registry2) error = %v", err)
	}

	gateway1, err := payment.NewMockGateway(25*time.Millisecond, 0, 1)
	if err != nil {
		t.Fatalf("NewMockGateway(gateway1) error = %v", err)
	}
	gateway2, err := payment.NewMockGateway(25*time.Millisecond, 0, 1)
	if err != nil {
		t.Fatalf("NewMockGateway(gateway2) error = %v", err)
	}
	tokens1, err := token.NewService("replica-secret")
	if err != nil {
		t.Fatalf("token.NewService(tokens1) error = %v", err)
	}
	tokens2, err := token.NewService("replica-secret")
	if err != nil {
		t.Fatalf("token.NewService(tokens2) error = %v", err)
	}
	service1, err := NewRevampService(registry1, gateway1, tokens1, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService(service1) error = %v", err)
	}
	service2, err := NewRevampService(registry2, gateway2, tokens2, metrics.NewRegistry(), time.Second)
	if err != nil {
		t.Fatalf("NewRevampService(service2) error = %v", err)
	}

	issuedAt := time.Now().UTC()
	token1, err := tokens1.Issue(token.Claims{
		Subject:     "replica-user-1",
		ClassCode:   "SL",
		Entitlement: 1,
		ExpiresAt:   issuedAt.Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("tokens1.Issue() error = %v", err)
	}
	token2, err := tokens2.Issue(token.Claims{
		Subject:     "replica-user-2",
		ClassCode:   "SL",
		Entitlement: 1,
		ExpiresAt:   issuedAt.Add(time.Hour),
	})
	if err != nil {
		t.Fatalf("tokens2.Issue() error = %v", err)
	}

	type bookingOutcome struct {
		ticket Ticket
		err    error
	}
	outcomes := make(chan bookingOutcome, 2)
	book := func(service *RevampService, userID, idemKey, bookingToken string) {
		ticket, err := service.Book(context.Background(), Request{
			TrainNumber:     train.Number,
			ClassCode:       "SL",
			OriginCode:      "AAA",
			DestinationCode: "BBB",
			JourneyDate:     issuedAt,
			UserID:          userID,
			AmountPaise:     1000,
			IdempotencyKey:  idemKey,
			BookingToken:    bookingToken,
		})
		if err == nil {
			ticket, err = service.Wait(context.Background(), idemKey)
		}
		outcomes <- bookingOutcome{ticket: ticket, err: err}
	}

	go book(service1, "replica-user-1", "replica-idem-1", token1)
	go book(service2, "replica-user-2", "replica-idem-2", token2)

	results := []bookingOutcome{<-outcomes, <-outcomes}
	var confirmed int
	var soldOut int
	for _, result := range results {
		switch {
		case result.err == nil && result.ticket.Status == StatusConfirmed:
			confirmed++
		case result.err == ErrSoldOut:
			soldOut++
		default:
			t.Fatalf("unexpected booking result: ticket=%+v err=%v", result.ticket, result.err)
		}
	}
	if confirmed != 1 || soldOut != 1 {
		t.Fatalf("replica outcomes confirmed=%d soldOut=%d, want 1 and 1", confirmed, soldOut)
	}

	spec := store.ShardSpec{
		Key:         "22222|"+issuedAt.Format("2006-01-02")+"|SL",
		TrainNumber: train.Number,
		ClassCode:   "SL",
		JourneyDate: issuedAt.Format("2006-01-02"),
		Berths:      1,
		Legs:        train.Legs(),
	}
	state, err := store1.LoadShard(ctx, spec)
	if err != nil {
		t.Fatalf("LoadShard() error = %v", err)
	}
	if len(state.Occupancy) != 1 {
		t.Fatalf("len(state.Occupancy) = %d, want 1", len(state.Occupancy))
	}
	if state.Occupancy[0] != 1 {
		t.Fatalf("state.Occupancy[0] = %b, want %b", state.Occupancy[0], uint64(1))
	}

	availability1, err := registry1.Availability(train.Number, "SL", "AAA", "BBB", issuedAt)
	if err != nil {
		t.Fatalf("registry1.Availability() error = %v", err)
	}
	availability2, err := registry2.Availability(train.Number, "SL", "AAA", "BBB", issuedAt)
	if err != nil {
		t.Fatalf("registry2.Availability() error = %v", err)
	}
	if availability1 != 0 || availability2 != 0 {
		t.Fatalf("availability after concurrent booking = (%d, %d), want (0, 0)", availability1, availability2)
	}
}

func stringsTrimSpaceOr(value, fallback string) string {
	if trimmed := strings.TrimSpace(value); trimmed != "" {
		return trimmed
	}
	return fallback
}
