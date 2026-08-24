#!/bin/sh
set -eu

QUEUE_NAME="${TATKAL_SQS_QUEUE:-tatkal-settlement}"
DLQ_NAME="${TATKAL_SQS_DLQ:-tatkal-settlement-dlq}"
MAX_RECEIVE="${TATKAL_SQS_MAX_RECEIVE:-5}"

DLQ_URL="$(awslocal sqs create-queue --queue-name "$DLQ_NAME" --query 'QueueUrl' --output text)"
DLQ_ARN="$(awslocal sqs get-queue-attributes --queue-url "$DLQ_URL" --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)"

awslocal sqs create-queue \
  --queue-name "$QUEUE_NAME" \
  --attributes "{\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"$DLQ_ARN\\\",\\\"maxReceiveCount\\\":\\\"$MAX_RECEIVE\\\"}\"}" >/dev/null
