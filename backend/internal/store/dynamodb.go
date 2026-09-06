package store

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	s3types "github.com/aws/aws-sdk-go-v2/service/s3/types"
)

type DynamoDBStore struct {
	tableName      string
	snapshotBucket string
	ddb            *dynamodb.Client
	s3             *s3.Client
}

func NewDynamoDBStore(ctx context.Context, cfg DynamoDBConfig) (*DynamoDBStore, error) {
	if strings.TrimSpace(cfg.Region) == "" {
		return nil, fmt.Errorf("store: AWS region is required")
	}
	if strings.TrimSpace(cfg.TableName) == "" {
		return nil, fmt.Errorf("store: DynamoDB table name is required")
	}

	loadOptions := []func(*config.LoadOptions) error{
		config.WithRegion(cfg.Region),
	}
	if cfg.EndpointURL != "" {
		loadOptions = append(loadOptions, config.WithCredentialsProvider(credentials.NewStaticCredentialsProvider("test", "test", "")))
	}
	awsCfg, err := config.LoadDefaultConfig(ctx, loadOptions...)
	if err != nil {
		return nil, fmt.Errorf("store: load AWS config: %w", err)
	}
	ddb := dynamodb.NewFromConfig(awsCfg, func(o *dynamodb.Options) {
		if cfg.EndpointURL != "" {
			o.BaseEndpoint = aws.String(cfg.EndpointURL)
		}
	})
	s3Client := s3.NewFromConfig(awsCfg, func(o *s3.Options) {
		if cfg.EndpointURL != "" {
			o.BaseEndpoint = aws.String(cfg.EndpointURL)
			o.UsePathStyle = true
		}
	})

	return &DynamoDBStore{
		tableName:      cfg.TableName,
		snapshotBucket: cfg.SnapshotBucket,
		ddb:            ddb,
		s3:             s3Client,
	}, nil
}

func (s *DynamoDBStore) EnsureShard(ctx context.Context, spec ShardSpec) error {
	for berth := 0; berth < spec.Berths; berth++ {
		_, err := s.ddb.PutItem(ctx, &dynamodb.PutItemInput{
			TableName: aws.String(s.tableName),
			Item: map[string]types.AttributeValue{
				"PK":  &types.AttributeValueMemberS{Value: berthPK(spec.Key, berth)},
				"SK":  &types.AttributeValueMemberS{Value: "STATE"},
				"occ": &types.AttributeValueMemberN{Value: "0"},
				"ver": &types.AttributeValueMemberN{Value: "0"},
			},
			ConditionExpression: aws.String("attribute_not_exists(PK)"),
		})
		var conflict *types.ConditionalCheckFailedException
		if err != nil && !errors.As(err, &conflict) {
			return fmt.Errorf("store: seed berth %d for %s: %w", berth, spec.Key, err)
		}
	}

	_, err := s.ddb.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.tableName),
		Item: map[string]types.AttributeValue{
			"PK":     &types.AttributeValueMemberS{Value: metaPK(spec.Key)},
			"SK":     &types.AttributeValueMemberS{Value: "STATE"},
			"frozen": &types.AttributeValueMemberBOOL{Value: false},
			"ver":    &types.AttributeValueMemberN{Value: "0"},
		},
		ConditionExpression: aws.String("attribute_not_exists(PK)"),
	})
	var conflict *types.ConditionalCheckFailedException
	if err != nil && !errors.As(err, &conflict) {
		return fmt.Errorf("store: seed metadata for %s: %w", spec.Key, err)
	}
	return nil
}

func (s *DynamoDBStore) LoadShard(ctx context.Context, spec ShardSpec) (ShardState, error) {
	occupancy := make([]uint64, spec.Berths)
	for berth := 0; berth < spec.Berths; berth++ {
		item, err := s.ddb.GetItem(ctx, &dynamodb.GetItemInput{
			TableName: aws.String(s.tableName),
			Key: map[string]types.AttributeValue{
				"PK": &types.AttributeValueMemberS{Value: berthPK(spec.Key, berth)},
				"SK": &types.AttributeValueMemberS{Value: "STATE"},
			},
			ConsistentRead: aws.Bool(true),
		})
		if err != nil {
			return ShardState{}, fmt.Errorf("store: load berth %d for %s: %w", berth, spec.Key, err)
		}
		if item.Item == nil {
			continue
		}
		occupancy[berth] = parseUint(item.Item["occ"])
	}

	meta, err := s.ddb.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: metaPK(spec.Key)},
			"SK": &types.AttributeValueMemberS{Value: "STATE"},
		},
		ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		return ShardState{}, fmt.Errorf("store: load metadata for %s: %w", spec.Key, err)
	}
	state := ShardState{Occupancy: occupancy}
	if meta.Item != nil {
		state.Frozen = parseBool(meta.Item["frozen"])
		state.Sequence = parseInt(meta.Item["ver"])
	}
	return state, nil
}

func (s *DynamoDBStore) TryReserve(ctx context.Context, req ReserveRequest) (ReserveResult, error) {
	next := req.ExpectedOccupancy | req.Mask
	output, err := s.ddb.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: berthPK(req.ShardKey, req.Berth)},
			"SK": &types.AttributeValueMemberS{Value: "STATE"},
		},
		UpdateExpression:    aws.String("SET occ = :next, ver = if_not_exists(ver, :zero) + :one, updatedAt = :updated"),
		ConditionExpression: aws.String("occ = :current"),
		ReturnValues:        types.ReturnValueAllNew,
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":current": &types.AttributeValueMemberN{Value: strconv.FormatUint(req.ExpectedOccupancy, 10)},
			":next":    &types.AttributeValueMemberN{Value: strconv.FormatUint(next, 10)},
			":one":     &types.AttributeValueMemberN{Value: "1"},
			":zero":    &types.AttributeValueMemberN{Value: "0"},
			":updated": &types.AttributeValueMemberS{Value: time.Now().UTC().Format(time.RFC3339Nano)},
		},
	})
	var conflict *types.ConditionalCheckFailedException
	if err != nil && errors.As(err, &conflict) {
		current, sequence, loadErr := s.loadCurrentState(ctx, req.ShardKey, req.Berth)
		if loadErr != nil {
			return ReserveResult{}, loadErr
		}
		return ReserveResult{Committed: false, Occupancy: current, Sequence: sequence}, nil
	}
	if err != nil {
		return ReserveResult{}, fmt.Errorf("store: reserve berth %d for %s: %w", req.Berth, req.ShardKey, err)
	}
	return ReserveResult{Committed: true, Occupancy: next, Sequence: parseInt(output.Attributes["ver"])}, nil
}

func (s *DynamoDBStore) Release(ctx context.Context, req ReleaseRequest) (ReserveResult, error) {
	next := req.ExpectedOccupancy &^ req.Mask
	output, err := s.ddb.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: berthPK(req.ShardKey, req.Berth)},
			"SK": &types.AttributeValueMemberS{Value: "STATE"},
		},
		UpdateExpression:    aws.String("SET occ = :next, ver = if_not_exists(ver, :zero) + :one, updatedAt = :updated"),
		ConditionExpression: aws.String("occ = :current"),
		ReturnValues:        types.ReturnValueAllNew,
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":current": &types.AttributeValueMemberN{Value: strconv.FormatUint(req.ExpectedOccupancy, 10)},
			":next":    &types.AttributeValueMemberN{Value: strconv.FormatUint(next, 10)},
			":one":     &types.AttributeValueMemberN{Value: "1"},
			":zero":    &types.AttributeValueMemberN{Value: "0"},
			":updated": &types.AttributeValueMemberS{Value: time.Now().UTC().Format(time.RFC3339Nano)},
		},
	})
	var conflict *types.ConditionalCheckFailedException
	if err != nil && errors.As(err, &conflict) {
		current, sequence, loadErr := s.loadCurrentState(ctx, req.ShardKey, req.Berth)
		if loadErr != nil {
			return ReserveResult{}, loadErr
		}
		return ReserveResult{Committed: false, Occupancy: current, Sequence: sequence}, nil
	}
	if err != nil {
		return ReserveResult{}, fmt.Errorf("store: release berth %d for %s: %w", req.Berth, req.ShardKey, err)
	}
	return ReserveResult{Committed: true, Occupancy: next, Sequence: parseInt(output.Attributes["ver"])}, nil
}

func (s *DynamoDBStore) Freeze(ctx context.Context, shardKey, reason string) error {
	_, err := s.ddb.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: metaPK(shardKey)},
			"SK": &types.AttributeValueMemberS{Value: "STATE"},
		},
		UpdateExpression: aws.String("SET frozen = :frozen, reason = :reason, updatedAt = :updated"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":frozen":  &types.AttributeValueMemberBOOL{Value: true},
			":reason":  &types.AttributeValueMemberS{Value: reason},
			":updated": &types.AttributeValueMemberS{Value: time.Now().UTC().Format(time.RFC3339Nano)},
		},
	})
	if err != nil {
		return fmt.Errorf("store: freeze shard %s: %w", shardKey, err)
	}
	return nil
}

func (s *DynamoDBStore) SaveSnapshot(ctx context.Context, snapshot Snapshot) error {
	if s.snapshotBucket == "" {
		return nil
	}
	payload, err := json.Marshal(snapshot)
	if err != nil {
		return fmt.Errorf("store: marshal snapshot: %w", err)
	}
	_, err = s.s3.PutObject(ctx, &s3.PutObjectInput{
		Bucket: aws.String(s.snapshotBucket),
		Key:    aws.String(snapshotObjectKey(snapshot.ShardKey)),
		Body:   bytes.NewReader(payload),
	})
	if err != nil {
		return fmt.Errorf("store: put snapshot %s: %w", snapshot.ShardKey, err)
	}
	return nil
}

func (s *DynamoDBStore) LoadSnapshot(ctx context.Context, spec ShardSpec) (Snapshot, bool, error) {
	if s.snapshotBucket == "" {
		return Snapshot{}, false, nil
	}
	object, err := s.s3.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(s.snapshotBucket),
		Key:    aws.String(snapshotObjectKey(spec.Key)),
	})
	var notFound *s3types.NoSuchKey
	if err != nil && errors.As(err, &notFound) {
		return Snapshot{}, false, nil
	}
	if err != nil {
		return Snapshot{}, false, fmt.Errorf("store: get snapshot %s: %w", spec.Key, err)
	}
	defer object.Body.Close()
	raw, err := io.ReadAll(object.Body)
	if err != nil {
		return Snapshot{}, false, fmt.Errorf("store: read snapshot %s: %w", spec.Key, err)
	}
	var snapshot Snapshot
	if err := json.Unmarshal(raw, &snapshot); err != nil {
		return Snapshot{}, false, fmt.Errorf("store: decode snapshot %s: %w", spec.Key, err)
	}
	return snapshot, true, nil
}

func (s *DynamoDBStore) ClaimIdempotency(ctx context.Context, key string, ttl time.Duration, record IdempotencyRecord) (IdempotencyRecord, bool, error) {
	now := time.Now().UTC()
	expiresAt := now.Add(ttl)
	record.Key = key
	record.ExpiresAt = expiresAt
	record.UpdatedAt = now

	_, err := s.ddb.PutItem(ctx, &dynamodb.PutItemInput{
		TableName:           aws.String(s.tableName),
		Item:                idempotencyItem(record),
		ConditionExpression: aws.String("attribute_not_exists(PK) OR expiresAt <= :now"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":now": &types.AttributeValueMemberN{Value: strconv.FormatInt(now.Unix(), 10)},
		},
	})
	var conflict *types.ConditionalCheckFailedException
	if err != nil && errors.As(err, &conflict) {
		existing, _, loadErr := s.GetIdempotency(ctx, key)
		return existing, false, loadErr
	}
	if err != nil {
		return IdempotencyRecord{}, false, fmt.Errorf("store: claim idempotency %s: %w", key, err)
	}
	return record, true, nil
}

func (s *DynamoDBStore) GetIdempotency(ctx context.Context, key string) (IdempotencyRecord, bool, error) {
	item, err := s.ddb.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: idemPK(key)},
			"SK": &types.AttributeValueMemberS{Value: "RECORD"},
		},
		ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		return IdempotencyRecord{}, false, fmt.Errorf("store: get idempotency %s: %w", key, err)
	}
	if item.Item == nil {
		return IdempotencyRecord{}, false, nil
	}
	record := IdempotencyRecord{
		Key:       key,
		Status:    parseString(item.Item["status"]),
		Payload:   parseBytes(item.Item["payload"]),
		Error:     parseString(item.Item["error"]),
		ExpiresAt: time.Unix(parseInt(item.Item["expiresAt"]), 0).UTC(),
	}
	if !record.ExpiresAt.IsZero() && !record.ExpiresAt.After(time.Now().UTC()) {
		return IdempotencyRecord{}, false, nil
	}
	return record, true, nil
}

func (s *DynamoDBStore) ListIdempotencyByStatus(ctx context.Context, status string, limit int) ([]IdempotencyRecord, error) {
	status = strings.TrimSpace(status)
	if status == "" {
		return nil, nil
	}
	if limit <= 0 {
		limit = 100
	}
	out := make([]IdempotencyRecord, 0, limit)
	input := &dynamodb.ScanInput{
		TableName:        aws.String(s.tableName),
		FilterExpression: aws.String("begins_with(PK, :prefix) AND #status = :status AND expiresAt > :now"),
		ExpressionAttributeNames: map[string]string{
			"#status": "status",
		},
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":prefix": &types.AttributeValueMemberS{Value: "IDEM#"},
			":status": &types.AttributeValueMemberS{Value: status},
			":now":    &types.AttributeValueMemberN{Value: strconv.FormatInt(time.Now().UTC().Unix(), 10)},
		},
		Limit: aws.Int32(int32(limit)),
	}
	for {
		page, err := s.ddb.Scan(ctx, input)
		if err != nil {
			return nil, fmt.Errorf("store: list idempotency by status %s: %w", status, err)
		}
		for _, item := range page.Items {
			key := strings.TrimPrefix(parseString(item["PK"]), "IDEM#")
			record := IdempotencyRecord{
				Key:       key,
				Status:    parseString(item["status"]),
				Payload:   parseBytes(item["payload"]),
				Error:     parseString(item["error"]),
				ExpiresAt: time.Unix(parseInt(item["expiresAt"]), 0).UTC(),
			}
			if updatedAt := parseString(item["updatedAt"]); updatedAt != "" {
				record.UpdatedAt, _ = time.Parse(time.RFC3339Nano, updatedAt)
			}
			out = append(out, record)
			if len(out) == limit {
				return out, nil
			}
		}
		if page.LastEvaluatedKey == nil || len(page.LastEvaluatedKey) == 0 {
			break
		}
		input.ExclusiveStartKey = page.LastEvaluatedKey
	}
	return out, nil
}

func (s *DynamoDBStore) SaveIdempotency(ctx context.Context, record IdempotencyRecord) error {
	_, err := s.ddb.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.tableName),
		Item:      idempotencyItem(record),
	})
	if err != nil {
		return fmt.Errorf("store: save idempotency %s: %w", record.Key, err)
	}
	return nil
}

func (s *DynamoDBStore) DeleteIdempotency(ctx context.Context, key string) error {
	_, err := s.ddb.DeleteItem(ctx, &dynamodb.DeleteItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: idemPK(key)},
			"SK": &types.AttributeValueMemberS{Value: "RECORD"},
		},
	})
	if err != nil {
		return fmt.Errorf("store: delete idempotency %s: %w", key, err)
	}
	return nil
}

func (s *DynamoDBStore) NextSequence(ctx context.Context, name string) (int64, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return 0, fmt.Errorf("store: sequence name is required")
	}

	output, err := s.ddb.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: sequencePK(name)},
			"SK": &types.AttributeValueMemberS{Value: "COUNTER"},
		},
		UpdateExpression: aws.String("ADD seq :one SET updatedAt = :updated"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":one":     &types.AttributeValueMemberN{Value: "1"},
			":updated": &types.AttributeValueMemberS{Value: time.Now().UTC().Format(time.RFC3339Nano)},
		},
		ReturnValues: types.ReturnValueUpdatedNew,
	})
	if err != nil {
		return 0, fmt.Errorf("store: increment sequence %s: %w", name, err)
	}
	return parseInt(output.Attributes["seq"]), nil
}

func (s *DynamoDBStore) SavePNR(ctx context.Context, record PNRRecord) error {
	record.PNR = strings.TrimSpace(record.PNR)
	if record.PNR == "" {
		return fmt.Errorf("store: pnr is required")
	}
	if record.UpdatedAt.IsZero() {
		record.UpdatedAt = time.Now().UTC()
	}

	item := map[string]types.AttributeValue{
		"PK":             &types.AttributeValueMemberS{Value: pnrPK(record.PNR)},
		"SK":             &types.AttributeValueMemberS{Value: "RECORD"},
		"pnr":            &types.AttributeValueMemberS{Value: record.PNR},
		"idempotencyKey": &types.AttributeValueMemberS{Value: record.IdempotencyKey},
		"updatedAt":      &types.AttributeValueMemberS{Value: record.UpdatedAt.UTC().Format(time.RFC3339Nano)},
	}
	if len(record.Payload) > 0 {
		item["payload"] = &types.AttributeValueMemberB{Value: record.Payload}
	}

	_, err := s.ddb.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.tableName),
		Item:      item,
	})
	if err != nil {
		return fmt.Errorf("store: save pnr %s: %w", record.PNR, err)
	}
	return nil
}

func (s *DynamoDBStore) GetPNR(ctx context.Context, pnr string) (PNRRecord, bool, error) {
	pnr = strings.TrimSpace(pnr)
	if pnr == "" {
		return PNRRecord{}, false, nil
	}

	item, err := s.ddb.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: pnrPK(pnr)},
			"SK": &types.AttributeValueMemberS{Value: "RECORD"},
		},
		ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		return PNRRecord{}, false, fmt.Errorf("store: get pnr %s: %w", pnr, err)
	}
	if item.Item == nil {
		return PNRRecord{}, false, nil
	}
	record := PNRRecord{
		PNR:            parseString(item.Item["pnr"]),
		IdempotencyKey: parseString(item.Item["idempotencyKey"]),
		Payload:        parseBytes(item.Item["payload"]),
	}
	if updatedAt := parseString(item.Item["updatedAt"]); updatedAt != "" {
		record.UpdatedAt, _ = time.Parse(time.RFC3339Nano, updatedAt)
	}
	return record, true, nil
}

func (s *DynamoDBStore) AppendLedger(ctx context.Context, entry LedgerEntry) error {
	payload, err := json.Marshal(entry.Metadata)
	if err != nil {
		return fmt.Errorf("store: marshal ledger metadata: %w", err)
	}
	_, err = s.ddb.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.tableName),
		Item:      ledgerItem(entry, payload),
	})
	if err != nil {
		return fmt.Errorf("store: append ledger %s: %w", entry.ID, err)
	}
	return nil
}

func (s *DynamoDBStore) CreateAllowance(ctx context.Context, tokenID string, count int, expiresAt time.Time) error {
	_, err := s.ddb.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.tableName),
		Item: map[string]types.AttributeValue{
			"PK":        &types.AttributeValueMemberS{Value: armPK(tokenID)},
			"SK":        &types.AttributeValueMemberS{Value: "RECORD"},
			"remaining": &types.AttributeValueMemberN{Value: strconv.Itoa(count)},
			"expiresAt": &types.AttributeValueMemberN{Value: strconv.FormatInt(expiresAt.Unix(), 10)},
		},
	})
	if err != nil {
		return fmt.Errorf("store: create allowance %s: %w", tokenID, err)
	}
	return nil
}

// ConsumeAllowance atomically decrements the named token's remaining count,
// conditioned on it being currently positive. This single conditional
// UpdateItem is what makes the entitlement safe to check from any replica
// task: whichever task issued the token, any task can consume it, and two
// tasks racing to consume the last unit can never both succeed.
func (s *DynamoDBStore) ConsumeAllowance(ctx context.Context, tokenID string) (bool, error) {
	now := time.Now().UTC()
	_, err := s.ddb.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: armPK(tokenID)},
			"SK": &types.AttributeValueMemberS{Value: "RECORD"},
		},
		UpdateExpression:    aws.String("SET remaining = remaining - :one"),
		ConditionExpression: aws.String("attribute_exists(PK) AND remaining > :zero AND expiresAt > :now"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":one":  &types.AttributeValueMemberN{Value: "1"},
			":zero": &types.AttributeValueMemberN{Value: "0"},
			":now":  &types.AttributeValueMemberN{Value: strconv.FormatInt(now.Unix(), 10)},
		},
	})
	var conflict *types.ConditionalCheckFailedException
	if err != nil && errors.As(err, &conflict) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("store: consume allowance %s: %w", tokenID, err)
	}
	return true, nil
}

func armPK(tokenID string) string {
	return "ARM#" + tokenID
}

func windowPK(key string) string {
	return "WINDOW#" + key
}

func (s *DynamoDBStore) CreateWindow(ctx context.Context, key, beacon string, queueOrder []int, openedAt time.Time) (bool, error) {
	orderJSON, err := json.Marshal(queueOrder)
	if err != nil {
		return false, fmt.Errorf("store: marshal window queue order: %w", err)
	}
	_, err = s.ddb.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.tableName),
		Item: map[string]types.AttributeValue{
			"PK":         &types.AttributeValueMemberS{Value: windowPK(key)},
			"SK":         &types.AttributeValueMemberS{Value: "RECORD"},
			"beacon":     &types.AttributeValueMemberS{Value: beacon},
			"queueOrder": &types.AttributeValueMemberS{Value: string(orderJSON)},
			"openedAt":   &types.AttributeValueMemberS{Value: openedAt.UTC().Format(time.RFC3339Nano)},
		},
		ConditionExpression: aws.String("attribute_not_exists(PK)"),
	})
	var conflict *types.ConditionalCheckFailedException
	if err != nil && errors.As(err, &conflict) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("store: create window %s: %w", key, err)
	}
	return true, nil
}

func (s *DynamoDBStore) LoadWindow(ctx context.Context, key string) (string, []int, time.Time, bool, error) {
	item, err := s.ddb.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: windowPK(key)},
			"SK": &types.AttributeValueMemberS{Value: "RECORD"},
		},
		ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		return "", nil, time.Time{}, false, fmt.Errorf("store: get window %s: %w", key, err)
	}
	if item.Item == nil {
		return "", nil, time.Time{}, false, nil
	}
	beacon := parseString(item.Item["beacon"])
	openedAt, err := time.Parse(time.RFC3339Nano, parseString(item.Item["openedAt"]))
	if err != nil {
		return "", nil, time.Time{}, false, fmt.Errorf("store: parse window %s openedAt: %w", key, err)
	}
	var queueOrder []int
	if raw := parseString(item.Item["queueOrder"]); raw != "" {
		if err := json.Unmarshal([]byte(raw), &queueOrder); err != nil {
			return "", nil, time.Time{}, false, fmt.Errorf("store: parse window %s queue order: %w", key, err)
		}
	}
	return beacon, queueOrder, openedAt, true, nil
}

func (s *DynamoDBStore) Health(ctx context.Context) Health {
	_, err := s.ddb.DescribeTable(ctx, &dynamodb.DescribeTableInput{TableName: aws.String(s.tableName)})
	if err != nil {
		return Health{Ready: false, Warm: false, Detail: err.Error()}
	}
	return Health{Ready: true, Warm: true}
}

func (s *DynamoDBStore) loadCurrentOccupancy(ctx context.Context, shardKey string, berth int) (uint64, error) {
	current, _, err := s.loadCurrentState(ctx, shardKey, berth)
	return current, err
}

func (s *DynamoDBStore) loadCurrentState(ctx context.Context, shardKey string, berth int) (uint64, int64, error) {
	item, err := s.ddb.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(s.tableName),
		Key: map[string]types.AttributeValue{
			"PK": &types.AttributeValueMemberS{Value: berthPK(shardKey, berth)},
			"SK": &types.AttributeValueMemberS{Value: "STATE"},
		},
		ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		return 0, 0, fmt.Errorf("store: reload berth %d for %s: %w", berth, shardKey, err)
	}
	return parseUint(item.Item["occ"]), parseInt(item.Item["ver"]), nil
}

func berthPK(shardKey string, berth int) string {
	parts := strings.Split(shardKey, "|")
	return fmt.Sprintf("T#%s#%s#%s#B#%04d", parts[0], parts[1], parts[2], berth)
}

func metaPK(shardKey string) string {
	parts := strings.Split(shardKey, "|")
	return fmt.Sprintf("T#%s#%s#%s#META", parts[0], parts[1], parts[2])
}

func idemPK(key string) string {
	return "IDEM#" + key
}

func ledgerPK(key string) string {
	return "LEDGER#" + key
}

func sequencePK(name string) string {
	return "SEQ#" + name
}

func pnrPK(pnr string) string {
	return "PNR#" + pnr
}

func ledgerSK(entry LedgerEntry) string {
	return fmt.Sprintf("%020d#%s", entry.At.UTC().UnixNano(), entry.ID)
}

func idempotencyItem(record IdempotencyRecord) map[string]types.AttributeValue {
	item := map[string]types.AttributeValue{
		"PK":        &types.AttributeValueMemberS{Value: idemPK(record.Key)},
		"SK":        &types.AttributeValueMemberS{Value: "RECORD"},
		"status":    &types.AttributeValueMemberS{Value: record.Status},
		"expiresAt": &types.AttributeValueMemberN{Value: strconv.FormatInt(record.ExpiresAt.Unix(), 10)},
		"updatedAt": &types.AttributeValueMemberS{Value: record.UpdatedAt.UTC().Format(time.RFC3339Nano)},
	}
	if len(record.Payload) > 0 {
		item["payload"] = &types.AttributeValueMemberB{Value: record.Payload}
	}
	if record.Error != "" {
		item["error"] = &types.AttributeValueMemberS{Value: record.Error}
	}
	return item
}

func ledgerItem(entry LedgerEntry, payload []byte) map[string]types.AttributeValue {
	item := map[string]types.AttributeValue{
		"PK":             &types.AttributeValueMemberS{Value: ledgerPK(entry.IdempotencyKey)},
		"SK":             &types.AttributeValueMemberS{Value: ledgerSK(entry)},
		"id":             &types.AttributeValueMemberS{Value: entry.ID},
		"amountPaise":    &types.AttributeValueMemberN{Value: strconv.FormatInt(entry.AmountPaise, 10)},
		"at":             &types.AttributeValueMemberS{Value: entry.At.UTC().Format(time.RFC3339Nano)},
		"idempotencyKey": &types.AttributeValueMemberS{Value: entry.IdempotencyKey},
		"type":           &types.AttributeValueMemberS{Value: entry.Type},
	}
	if entry.PNR != "" {
		item["pnr"] = &types.AttributeValueMemberS{Value: entry.PNR}
	}
	if string(payload) != "" && string(payload) != "null" {
		item["metadata"] = &types.AttributeValueMemberS{Value: string(payload)}
	}
	return item
}

func snapshotObjectKey(shardKey string) string {
	return "snapshots/" + strings.NewReplacer("|", "_", "/", "_").Replace(shardKey) + ".json"
}

func parseUint(value types.AttributeValue) uint64 {
	if value == nil {
		return 0
	}
	member, ok := value.(*types.AttributeValueMemberN)
	if !ok {
		return 0
	}
	parsed, _ := strconv.ParseUint(member.Value, 10, 64)
	return parsed
}

func parseInt(value types.AttributeValue) int64 {
	if value == nil {
		return 0
	}
	member, ok := value.(*types.AttributeValueMemberN)
	if !ok {
		return 0
	}
	parsed, _ := strconv.ParseInt(member.Value, 10, 64)
	return parsed
}

func parseString(value types.AttributeValue) string {
	if value == nil {
		return ""
	}
	member, ok := value.(*types.AttributeValueMemberS)
	if !ok {
		return ""
	}
	return member.Value
}

func parseBool(value types.AttributeValue) bool {
	if value == nil {
		return false
	}
	member, ok := value.(*types.AttributeValueMemberBOOL)
	if !ok {
		return false
	}
	return member.Value
}

func parseBytes(value types.AttributeValue) []byte {
	if value == nil {
		return nil
	}
	member, ok := value.(*types.AttributeValueMemberB)
	if !ok {
		return nil
	}
	return member.Value
}
