# Alerting and the one dashboard anyone looks at during a window.
#
# The alarms that matter here are not CPU. They are the correctness invariants:
# a duplicate PNR or an oversell is a P0 regardless of how healthy the fleet
# looks, and DynamoDB throttling at 10:00:00 is the failure mode this whole
# architecture was shaped to avoid.

resource "aws_sns_topic" "alerts" {
  name              = "${var.name_prefix}-alerts"
  kms_master_key_id = "alias/aws/sns"
}

resource "aws_sns_topic_subscription" "email" {
  for_each  = toset(var.alert_emails)
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = each.value
}

# ---------- correctness alarms ----------

# These read custom metrics the app emits. They are the invariants from
# docs/09-engineering.md §6 — any non-zero value is an incident, not a budget.
resource "aws_cloudwatch_metric_alarm" "duplicate_pnr" {
  alarm_name          = "${var.name_prefix}-duplicate-pnr"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "DuplicatePNR"
  namespace           = var.metric_namespace
  period              = 60
  statistic           = "Sum"
  threshold           = 0
  alarm_description   = "P0. A PNR was issued twice. The idempotency claim failed."
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "oversell" {
  alarm_name          = "${var.name_prefix}-oversell"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "OverlapViolation"
  namespace           = var.metric_namespace
  period              = 60
  statistic           = "Sum"
  threshold           = 0
  alarm_description   = "P0. Two bookings overlap on one berth. This should be unrepresentable — investigate the conditional write."
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

# Tier 1 filtering is what keeps DynamoDB cost and latency sane. If the reject
# ratio collapses, every request is reaching the network and the bill follows.
resource "aws_cloudwatch_metric_alarm" "reject_ratio" {
  alarm_name          = "${var.name_prefix}-tier1-reject-ratio-low"
  comparison_operator = "LessThanThreshold"
  evaluation_periods  = 3
  threshold           = var.min_reject_ratio
  alarm_description   = "In-memory filter is no longer rejecting most traffic; DynamoDB load and cost will spike."
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]

  metric_query {
    id          = "ratio"
    expression  = "rejects / IF(requests > 0, requests, 1)"
    label       = "Tier-1 reject ratio"
    return_data = true
  }
  metric_query {
    id = "rejects"
    metric {
      metric_name = "FastRejects"
      namespace   = var.metric_namespace
      period      = 60
      stat        = "Sum"
    }
  }
  metric_query {
    id = "requests"
    metric {
      metric_name = "BookingRequests"
      namespace   = var.metric_namespace
      period      = 60
      stat        = "Sum"
    }
  }
}

resource "aws_cloudwatch_dashboard" "this" {
  dashboard_name = "${var.name_prefix}-tatkal"
  dashboard_body = jsonencode({
    widgets = [
      {
        type = "text", x = 0, y = 0, width = 24, height = 2
        properties = {
          markdown = "# Tatkal — window dashboard\nAC 10:00 IST · non-AC 11:00 IST · pre-scale 09:30 IST (04:00 UTC)\n**Zero is the only acceptable value for duplicate PNRs and overlap violations.**"
        }
      },
      {
        type = "metric", x = 0, y = 2, width = 12, height = 6
        properties = {
          title  = "Requests and rejects"
          region = var.region
          metrics = [
            [var.metric_namespace, "BookingRequests", { stat = "Sum", label = "requests" }],
            [".", "FastRejects", { stat = "Sum", label = "tier-1 rejects" }],
            [".", "Allocations", { stat = "Sum", label = "confirmed" }],
          ]
          period = 60
        }
      },
      {
        type = "metric", x = 12, y = 2, width = 12, height = 6
        properties = {
          title  = "Correctness — must stay flat at zero"
          region = var.region
          metrics = [
            [var.metric_namespace, "DuplicatePNR", { stat = "Sum" }],
            [".", "OverlapViolation", { stat = "Sum" }],
          ]
          period = 60
        }
      },
      {
        type = "metric", x = 0, y = 8, width = 12, height = 6
        properties = {
          title  = "DynamoDB — throttling is the demo-day risk"
          region = var.region
          metrics = [
            ["AWS/DynamoDB", "ThrottledRequests", "TableName", var.dynamodb_table_name, { stat = "Sum" }],
            [".", "SuccessfulRequestLatency", ".", ".", { stat = "p99", label = "p99 latency" }],
          ]
          period = 60
        }
      },
      {
        type = "metric", x = 12, y = 8, width = 12, height = 6
        properties = {
          title  = "Edge"
          region = var.region
          metrics = [
            ["AWS/ApplicationELB", "RequestCount", "LoadBalancer", var.alb_arn_suffix, { stat = "Sum" }],
            [".", "TargetResponseTime", ".", ".", { stat = "p95" }],
            [".", "HTTPCode_Target_5XX_Count", ".", ".", { stat = "Sum" }],
            [".", "HTTPCode_Target_3XX_Count", ".", ".", { stat = "Sum", visible = false }],
          ]
          period = 60
        }
      },
      {
        type = "metric", x = 0, y = 14, width = 24, height = 6
        properties = {
          title  = "Fleet"
          region = var.region
          metrics = [
            ["ECS/ContainerInsights", "RunningTaskCount", "ClusterName", var.ecs_cluster_name, "ServiceName", var.ecs_service_name],
            ["AWS/ECS", "CPUUtilization", "ClusterName", var.ecs_cluster_name, "ServiceName", var.ecs_service_name, { stat = "Average" }],
            [".", "MemoryUtilization", ".", ".", ".", ".", { stat = "Average" }],
          ]
          period = 60
        }
      },
    ]
  })
}
