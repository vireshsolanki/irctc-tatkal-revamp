#!/bin/sh
set -eu

awslocal cloudformation deploy \
  --stack-name tatkal-local-ecs \
  --template-file /opt/tatkal/localstack/ecs-fargate-stack.yml \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides \
    EnvironmentName=tatkal-local \
    QueueName="${TATKAL_SQS_QUEUE:-tatkal-settlement}" \
    DeadLetterQueueName="${TATKAL_SQS_DLQ:-tatkal-settlement-dlq}" \
    FrontendImage=nginx:alpine \
    BackendImage=nginx:alpine >/dev/null
