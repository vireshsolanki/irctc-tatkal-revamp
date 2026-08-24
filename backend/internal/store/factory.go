package store

import (
	"context"
	"os"
	"strings"
)

type DynamoDBConfig struct {
	Region         string
	EndpointURL    string
	TableName      string
	SnapshotBucket string
}

func OpenFromEnv(ctx context.Context) (Store, error) {
	switch strings.ToLower(strings.TrimSpace(os.Getenv("TATKAL_STORE_DRIVER"))) {
	case "", "memory":
		return NewMemoryStore(), nil
	case "dynamodb":
		return NewDynamoDBStore(ctx, DynamoDBConfig{
			Region:         getenv("AWS_REGION", "ap-south-1"),
			EndpointURL:    strings.TrimSpace(os.Getenv("AWS_ENDPOINT_URL")),
			TableName:      getenv("TATKAL_DDB_TABLE", "tatkal"),
			SnapshotBucket: getenv("TATKAL_S3_SNAPSHOT_BUCKET", "tatkal-snapshots"),
		})
	default:
		return NewMemoryStore(), nil
	}
}

func getenv(key, fallback string) string {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	return value
}
