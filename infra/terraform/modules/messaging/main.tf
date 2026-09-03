# Settlement queue. Payment is settled AFTER the berth is committed, so this
# queue holds work that must not be lost — a dropped message is a berth held
# against a payment that never settles.
#
# The DLQ is the safety net: after maxReceiveCount failures a message stops
# being retried forever and lands somewhere a human can see it.

resource "aws_kms_key" "this" {
  description             = "${var.name_prefix} messaging"
  enable_key_rotation     = true
  deletion_window_in_days = 30
}

resource "aws_kms_alias" "this" {
  name          = "alias/${var.name_prefix}-messaging"
  target_key_id = aws_kms_key.this.key_id
}

resource "aws_sqs_queue" "settlement_dlq" {
  name                      = "${var.name_prefix}-settlement-dlq"
  message_retention_seconds = var.dlq_retention_seconds
  kms_master_key_id         = aws_kms_key.this.arn
  sqs_managed_sse_enabled   = false
  tags                      = { Plane = "settlement" }
}

resource "aws_sqs_queue" "settlement" {
  name                       = "${var.name_prefix}-settlement"
  visibility_timeout_seconds = var.visibility_timeout_seconds
  message_retention_seconds  = var.retention_seconds
  receive_wait_time_seconds  = 20 # long polling: fewer empty receives, lower cost
  kms_master_key_id          = aws_kms_key.this.arn
  sqs_managed_sse_enabled    = false

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.settlement_dlq.arn
    maxReceiveCount     = var.max_receive_count
  })

  tags = { Plane = "settlement" }
}

resource "aws_sqs_queue_redrive_allow_policy" "dlq" {
  queue_url = aws_sqs_queue.settlement_dlq.id
  redrive_allow_policy = jsonencode({
    redrivePermission = "byQueue"
    sourceQueueArns   = [aws_sqs_queue.settlement.arn]
  })
}

# Anything in the DLQ is a settlement that never completed. That is money and
# a held berth, so it pages rather than sitting on a dashboard.
resource "aws_cloudwatch_metric_alarm" "dlq_not_empty" {
  alarm_name          = "${var.name_prefix}-settlement-dlq-not-empty"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "ApproximateNumberOfMessagesVisible"
  namespace           = "AWS/SQS"
  period              = 60
  statistic           = "Maximum"
  threshold           = 0
  alarm_description   = "Settlement DLQ is non-empty: a payment never settled and a berth may be held."
  treat_missing_data  = "notBreaching"
  dimensions          = { QueueName = aws_sqs_queue.settlement_dlq.name }
  alarm_actions       = var.alarm_topic_arns
}

resource "aws_cloudwatch_metric_alarm" "queue_age" {
  alarm_name          = "${var.name_prefix}-settlement-age-high"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "ApproximateAgeOfOldestMessage"
  namespace           = "AWS/SQS"
  period              = 60
  statistic           = "Maximum"
  threshold           = var.max_message_age_seconds
  alarm_description   = "Settlement is falling behind — the settler pool is undersized for the burst."
  treat_missing_data  = "notBreaching"
  dimensions          = { QueueName = aws_sqs_queue.settlement.name }
  alarm_actions       = var.alarm_topic_arns
}
