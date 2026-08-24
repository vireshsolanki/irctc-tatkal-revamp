#!/bin/sh
set -eu

awslocal s3 mb "s3://${TATKAL_S3_SNAPSHOT_BUCKET:-tatkal-snapshots}" >/dev/null 2>&1 || true

awslocal dynamodb create-table \
  --table-name "${TATKAL_DDB_TABLE:-tatkal}" \
  --attribute-definitions \
    AttributeName=PK,AttributeType=S \
    AttributeName=SK,AttributeType=S \
  --key-schema \
    AttributeName=PK,KeyType=HASH \
    AttributeName=SK,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST \
  --stream-specification StreamEnabled=true,StreamViewType=NEW_AND_OLD_IMAGES >/dev/null 2>&1 || true

awslocal dynamodb update-time-to-live \
  --table-name "${TATKAL_DDB_TABLE:-tatkal}" \
  --time-to-live-specification "Enabled=true, AttributeName=expiresAt" >/dev/null 2>&1 || true
