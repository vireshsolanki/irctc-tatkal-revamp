# Allocation plane: the DynamoDB table that arbitrates every berth, plus the
# S3 bucket cold nodes warm from.
#
# THE CRITICAL SETTING IS warm_throughput.
#
# A new on-demand table starts at roughly 4,000 write units/sec, and AWS
# throttles when traffic exceeds double the previous peak within 30 minutes.
# Tatkal goes from idle at 09:59:59 to a national stampede at 10:00:00 — the
# exact pathological case for on-demand auto-scaling. Left at the default this
# table throttles on demo day. See docs/07-storage-architecture.md §5.
#
# Partition key design matters just as much: the berth is IN the key, so a
# train's berths spread across many partitions. Keying by train alone would put
# a popular train on one partition and hit the 1,000 WCU/s per-partition
# ceiling immediately.

resource "aws_kms_key" "this" {
  description             = "${var.name_prefix} allocation plane"
  enable_key_rotation     = true
  deletion_window_in_days = 30
}

resource "aws_kms_alias" "this" {
  name          = "alias/${var.name_prefix}-allocation"
  target_key_id = aws_kms_key.this.key_id
}

resource "aws_dynamodb_table" "tatkal" {
  name         = "${var.name_prefix}-tatkal"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "PK"
  range_key    = "SK"

  attribute {
    name = "PK"
    type = "S"
  }
  attribute {
    name = "SK"
    type = "S"
  }

  # Pre-provision instantaneous capacity for the window. Without this the
  # doubling rule throttles the burst before it reaches the allocator.
  warm_throughput {
    read_units_per_second  = var.warm_read_units
    write_units_per_second = var.warm_write_units
  }

  # Idempotency records expire on their own. This is what removes the
  # unbounded in-process map the review flagged — no reaper needed.
  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }

  # The append-only log. Feeds availability projections and cold-start replay.
  stream_enabled   = true
  stream_view_type = "NEW_AND_OLD_IMAGES"

  point_in_time_recovery { enabled = true }

  server_side_encryption {
    enabled     = true
    kms_key_arn = aws_kms_key.this.arn
  }

  deletion_protection_enabled = var.deletion_protection

  tags = { Name = "${var.name_prefix}-tatkal", Plane = "allocation" }

  lifecycle {
    prevent_destroy = true
  }
}

# Cold-start snapshots. A replacement task loads the latest snapshot then
# replays the stream, rather than scanning the table.
resource "aws_s3_bucket" "snapshots" {
  bucket = "${var.name_prefix}-snapshots-${var.account_alias}"
  tags   = { Plane = "allocation" }
}

resource "aws_s3_bucket_versioning" "snapshots" {
  bucket = aws_s3_bucket.snapshots.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "snapshots" {
  bucket = aws_s3_bucket.snapshots.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.this.arn
    }
    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_public_access_block" "snapshots" {
  bucket                  = aws_s3_bucket.snapshots.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "snapshots" {
  bucket = aws_s3_bucket.snapshots.id

  rule {
    id     = "expire-old-snapshots"
    status = "Enabled"
    filter {}

    # Only the newest snapshot is ever read; the rest are for forensics.
    noncurrent_version_expiration { noncurrent_days = var.snapshot_retention_days }
    expiration { days = var.snapshot_retention_days }

    abort_incomplete_multipart_upload { days_after_initiation = 1 }
  }
}

# Auto-scaling is not configurable on PAY_PER_REQUEST, so the guard rail is an
# alarm rather than a limit: if we are throttled at all during a window, the
# warm throughput was set too low.
resource "aws_cloudwatch_metric_alarm" "write_throttle" {
  alarm_name          = "${var.name_prefix}-ddb-write-throttled"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "ThrottledRequests"
  namespace           = "AWS/DynamoDB"
  period              = 60
  statistic           = "Sum"
  threshold           = 0
  alarm_description   = "DynamoDB throttled a request. At Tatkal open this means warm_throughput is too low."
  treat_missing_data  = "notBreaching"
  dimensions          = { TableName = aws_dynamodb_table.tatkal.name }
  alarm_actions       = var.alarm_topic_arns
  ok_actions          = var.alarm_topic_arns
}

resource "aws_cloudwatch_metric_alarm" "system_errors" {
  alarm_name          = "${var.name_prefix}-ddb-system-errors"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "SystemErrors"
  namespace           = "AWS/DynamoDB"
  period              = 60
  statistic           = "Sum"
  threshold           = 0
  alarm_description   = "DynamoDB returned 5xx. Conditional writes are the correctness gate — failures here are P0."
  treat_missing_data  = "notBreaching"
  dimensions          = { TableName = aws_dynamodb_table.tatkal.name }
  alarm_actions       = var.alarm_topic_arns
}
