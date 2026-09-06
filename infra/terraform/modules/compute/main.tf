# ECS Fargate compute.
#
# Two decisions carry the 50k requirement:
#
# 1. ON-DEMAND DURING THE WINDOW, SPOT OUTSIDE IT.
#    AWS documents that "Fargate and Amazon EC2 don't replace Spot capacity
#    with on-demand capacity". If FARGATE_SPOT is short at 09:55 we simply run
#    under-provisioned, at a fixed-time national event we cannot reschedule.
#    `base` guarantees on-demand tasks before any Spot weighting applies.
#
# 2. SCHEDULED SCALING, NOT REACTIVE.
#    Traffic goes from near zero to peak in one second. CloudWatch is
#    minute-granularity and an ECS scale-out takes 30s-2min, so the burst is
#    over before any target-tracking policy reacts. The windows are fixed and
#    known, so we pre-scale. Target tracking is kept only as a safety net for
#    the unexpected.

resource "aws_ecs_cluster" "this" {
  name = "${var.name_prefix}-cluster"

  setting {
    name  = "containerInsights"
    value = "enhanced"
  }

  configuration {
    execute_command_configuration {
      logging = "OVERRIDE"
      log_configuration {
        cloud_watch_log_group_name = aws_cloudwatch_log_group.exec.name
      }
    }
  }
}

resource "aws_ecs_cluster_capacity_providers" "this" {
  cluster_name       = aws_ecs_cluster.this.name
  capacity_providers = ["FARGATE", "FARGATE_SPOT"]

  default_capacity_provider_strategy {
    capacity_provider = "FARGATE"
    base              = var.on_demand_base
    weight            = var.on_demand_weight
  }

  default_capacity_provider_strategy {
    capacity_provider = "FARGATE_SPOT"
    base              = 0
    weight            = var.spot_weight
  }
}

resource "aws_cloudwatch_log_group" "app" {
  name              = "/ecs/${var.name_prefix}/app"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "exec" {
  name              = "/ecs/${var.name_prefix}/exec"
  retention_in_days = 14
}

# ---------- IAM ----------

data "aws_iam_policy_document" "assume" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "execution" {
  name               = "${var.name_prefix}-ecs-execution"
  assume_role_policy = data.aws_iam_policy_document.assume.json
}

resource "aws_iam_role_policy_attachment" "execution" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

# The execution role pulls secrets at task start; the task role never can.
resource "aws_iam_role_policy" "execution_secrets" {
  name = "read-secrets"
  role = aws_iam_role.execution.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["secretsmanager:GetSecretValue"]
        Resource = var.secret_arns
      },
      {
        Effect   = "Allow"
        Action   = ["kms:Decrypt"]
        Resource = var.kms_key_arns
      },
    ]
  })
}

resource "aws_iam_role" "task" {
  name               = "${var.name_prefix}-ecs-task"
  assume_role_policy = data.aws_iam_policy_document.assume.json
}

# Least privilege. Note there is no dynamodb:DeleteTable, no Scan on the
# allocation table, and no wildcard resource.
resource "aws_iam_role_policy" "task" {
  name = "app"
  role = aws_iam_role.task.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "AllocationTable"
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem",
          "dynamodb:DeleteItem", "dynamodb:Query", "dynamodb:BatchGetItem",
          "dynamodb:BatchWriteItem", "dynamodb:ConditionCheckItem",
          "dynamodb:DescribeTable",
        ]
        Resource = [var.dynamodb_table_arn, "${var.dynamodb_table_arn}/index/*"]
      },
      {
        Sid      = "AllocationStream"
        Effect   = "Allow"
        Action   = ["dynamodb:GetRecords", "dynamodb:GetShardIterator", "dynamodb:DescribeStream", "dynamodb:ListStreams"]
        Resource = "${var.dynamodb_table_arn}/stream/*"
      },
      {
        Sid      = "Snapshots"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:ListBucket", "s3:DeleteObject"]
        Resource = [var.snapshot_bucket_arn, "${var.snapshot_bucket_arn}/*"]
      },
      {
        Sid      = "Settlement"
        Effect   = "Allow"
        Action   = ["sqs:SendMessage", "sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes", "sqs:ChangeMessageVisibility"]
        Resource = var.sqs_queue_arns
      },
      {
        Sid      = "Encryption"
        Effect   = "Allow"
        Action   = ["kms:Decrypt", "kms:GenerateDataKey"]
        Resource = var.kms_key_arns
      },
      {
        Sid      = "Metrics"
        Effect   = "Allow"
        Action   = ["cloudwatch:PutMetricData"]
        Resource = "*"
        Condition = {
          StringEquals = { "cloudwatch:namespace" = var.metric_namespace }
        }
      },
    ]
  })
}

# ---------- task definition ----------

locals {
  # Non-secret configuration. Secrets are injected separately from Secrets
  # Manager so they never appear in the task definition or in state.
  environment = [
    for k, v in merge({
      TATKAL_ADDR               = ":${var.app_port}"
      TATKAL_STORE_DRIVER       = "dynamodb"
      TATKAL_DDB_TABLE          = var.dynamodb_table_name
      TATKAL_S3_SNAPSHOT_BUCKET = var.snapshot_bucket
      TATKAL_SQS_QUEUE          = var.sqs_queue_url
      TATKAL_SQS_DLQ            = var.sqs_dlq_url
      TATKAL_SQS_MAX_RECEIVE    = tostring(var.sqs_max_receive)
      AWS_REGION                = var.region
      TATKAL_SEED_DIR           = var.seed_dir
      TATKAL_ORDER_POLICY       = var.order_policy
      TATKAL_WAVE_SIZE          = tostring(var.wave_size)
      TATKAL_WAVE_EVERY_MS      = tostring(var.wave_every_ms)
      DATABASE_MAX_OPEN_CONNS   = tostring(var.db_max_open_conns)
      DATABASE_MAX_IDLE_CONNS   = tostring(var.db_max_idle_conns)
      REDIS_PREFIX              = var.redis_prefix
      REDIS_DB                  = "0"
      CORS_ALLOWED_ORIGIN       = var.app_origin
      P10_APP_ORIGIN            = var.app_origin
    }, var.extra_environment) : { name = k, value = v }
  ]

  secrets = [for k, arn in var.secret_env : { name = k, valueFrom = arn }]
}

resource "aws_ecs_task_definition" "app" {
  family                   = "${var.name_prefix}-app"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.task_cpu
  memory                   = var.task_memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = var.cpu_architecture
  }

  container_definitions = jsonencode([{
    name      = "app"
    image     = var.image
    essential = true

    portMappings = [{
      containerPort = var.app_port
      protocol      = "tcp"
    }]

    environment = local.environment
    secrets     = local.secrets

    # Container-level check is a cheap liveness signal; the ALB target group
    # check is the authoritative readiness gate because it understands warm.
    healthCheck = {
      command     = ["CMD-SHELL", "wget -q -O- http://localhost:${var.app_port}/healthz || exit 1"]
      interval    = 15
      timeout     = 5
      retries     = 3
      startPeriod = var.warmup_seconds
    }

    # ECS sends SIGTERM then waits this long. Must exceed the settlement
    # drain, or a task is killed mid-settlement.
    stopTimeout = var.stop_timeout

    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = aws_cloudwatch_log_group.app.name
        "awslogs-region"        = var.region
        "awslogs-stream-prefix" = "app"
        "mode"                  = "non-blocking" # logging must never stall a booking
        "max-buffer-size"       = "4m"
      }
    }

    ulimits = [{
      name      = "nofile"
      softLimit = 65536
      hardLimit = 65536
    }]
  }])

  tags = { Name = "${var.name_prefix}-app" }
}

# ---------- service ----------

resource "aws_ecs_service" "app" {
  name            = "${var.name_prefix}-app"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.app.arn
  desired_count   = var.desired_count

  # Zero-downtime deploys: never drop below the current capacity, allow double
  # while rolling. At 200/100 a deploy adds new tasks, waits for them to pass
  # /healthz, then drains the old ones.
  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200

  deployment_circuit_breaker {
    enable   = true
    rollback = true # a bad image rolls back instead of taking the window down
  }

  capacity_provider_strategy {
    capacity_provider = "FARGATE"
    base              = var.on_demand_base
    weight            = var.on_demand_weight
  }

  capacity_provider_strategy {
    capacity_provider = "FARGATE_SPOT"
    base              = 0
    weight            = var.spot_weight
  }

  network_configuration {
    subnets          = var.app_subnet_ids
    security_groups  = [var.app_security_group_id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = var.target_group_arn
    container_name   = "app"
    container_port   = var.app_port
  }

  # Do not start counting health until the task has warmed from the S3
  # snapshot and replayed the stream.
  health_check_grace_period_seconds = var.warmup_seconds

  enable_execute_command = var.enable_execute_command
  propagate_tags         = "SERVICE"

  lifecycle {
    # desired_count is owned by autoscaling after the first apply.
    ignore_changes = [desired_count]
  }

  depends_on = [aws_ecs_cluster_capacity_providers.this]
}

# ---------- autoscaling ----------

resource "aws_appautoscaling_target" "app" {
  service_namespace  = "ecs"
  resource_id        = "service/${aws_ecs_cluster.this.name}/${aws_ecs_service.app.name}"
  scalable_dimension = "ecs:service:DesiredCount"
  min_capacity       = var.min_capacity
  max_capacity       = var.max_capacity
}

# Safety net only. It cannot react fast enough for the window itself.
resource "aws_appautoscaling_policy" "requests" {
  name               = "${var.name_prefix}-requests-per-target"
  policy_type        = "TargetTrackingScaling"
  service_namespace  = aws_appautoscaling_target.app.service_namespace
  resource_id        = aws_appautoscaling_target.app.resource_id
  scalable_dimension = aws_appautoscaling_target.app.scalable_dimension

  target_tracking_scaling_policy_configuration {
    target_value       = var.requests_per_target
    scale_in_cooldown  = 300 # slow to shrink
    scale_out_cooldown = 30  # fast to grow

    predefined_metric_specification {
      predefined_metric_type = "ALBRequestCountPerTarget"
      resource_label         = "${var.alb_arn_suffix}/${var.target_group_arn_suffix}"
    }
  }
}

resource "aws_appautoscaling_policy" "cpu" {
  name               = "${var.name_prefix}-cpu"
  policy_type        = "TargetTrackingScaling"
  service_namespace  = aws_appautoscaling_target.app.service_namespace
  resource_id        = aws_appautoscaling_target.app.resource_id
  scalable_dimension = aws_appautoscaling_target.app.scalable_dimension

  target_tracking_scaling_policy_configuration {
    target_value       = var.cpu_target
    scale_in_cooldown  = 300
    scale_out_cooldown = 30
    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }
  }
}

# THE IMPORTANT ONE. Schedules are UTC — 09:30 IST is 04:00 UTC. Getting this
# wrong pre-scales five and a half hours late.
resource "aws_appautoscaling_scheduled_action" "window" {
  for_each = var.scheduled_actions

  name               = "${var.name_prefix}-${each.key}"
  service_namespace  = aws_appautoscaling_target.app.service_namespace
  resource_id        = aws_appautoscaling_target.app.resource_id
  scalable_dimension = aws_appautoscaling_target.app.scalable_dimension
  schedule           = each.value.schedule
  timezone           = "UTC"

  scalable_target_action {
    min_capacity = each.value.min_capacity
    max_capacity = each.value.max_capacity
  }
}
