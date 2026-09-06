# Account plane: Postgres for user management, Redis for OTP and session
# revocation.
#
# The architectural rule this layer exists to honour: NEITHER OF THESE IS ON
# THE BOOKING PATH. A signed booking token carries identity, so Postgres and
# Redis can both be entirely unavailable at 10:00:00 and bookings still commit.
# That is what makes it safe to depend on them at all.
#
# They still get Multi-AZ and automatic failover, because losing them means
# losing logins, and losing logins during a Tatkal window is its own outage.

data "aws_caller_identity" "current" {}

resource "aws_kms_key" "this" {
  description             = "${var.name_prefix} account plane"
  enable_key_rotation     = true
  deletion_window_in_days = 30

  # CloudWatch Logs will not encrypt with a CMK unless the key's own policy
  # explicitly grants the regional logs service principal permission, scoped
  # to log groups in this account/region. Without this, log group creation
  # fails with AccessDeniedException even though the caller has kms:* on the
  # key via IAM — key policies and IAM policies are both evaluated, and a key
  # with only the default "root can do everything" statement does not grant
  # the AWS service itself anything.
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "EnableRootPermissions"
        Effect    = "Allow"
        Principal = { AWS = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root" }
        Action    = "kms:*"
        Resource  = "*"
      },
      {
        Sid    = "AllowCloudWatchLogs"
        Effect = "Allow"
        Principal = {
          Service = "logs.${data.aws_region.current.region}.amazonaws.com"
        }
        Action = [
          "kms:Encrypt*", "kms:Decrypt*", "kms:ReEncrypt*",
          "kms:GenerateDataKey*", "kms:Describe*",
        ]
        Resource = "*"
        Condition = {
          ArnLike = {
            "kms:EncryptionContext:aws:logs:arn" = "arn:aws:logs:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:log-group:*"
          }
        }
      },
    ]
  })
}

data "aws_region" "current" {}

resource "aws_kms_alias" "this" {
  name          = "alias/${var.name_prefix}-account"
  target_key_id = aws_kms_key.this.key_id
}

# ---------- Postgres ----------

resource "random_password" "db" {
  length  = 32
  special = false # avoids URL-encoding pain in DATABASE_URL
}

resource "aws_secretsmanager_secret" "db" {
  name                    = "${var.name_prefix}/rds/master"
  kms_key_id              = aws_kms_key.this.arn
  recovery_window_in_days = var.secret_recovery_days
}

resource "aws_secretsmanager_secret_version" "db" {
  secret_id = aws_secretsmanager_secret.db.id
  secret_string = jsonencode({
    username = var.db_username
    password = random_password.db.result
    dbname   = var.db_name
    host     = aws_db_instance.this.address
    port     = aws_db_instance.this.port
    url      = "postgres://${var.db_username}:${random_password.db.result}@${aws_db_instance.this.endpoint}/${var.db_name}?sslmode=require"
  })
}

resource "aws_db_subnet_group" "this" {
  name       = "${var.name_prefix}-db"
  subnet_ids = var.data_subnet_ids
}

resource "aws_db_parameter_group" "this" {
  name_prefix = "${var.name_prefix}-pg-"
  family      = var.db_parameter_family

  # The account plane is read-heavy and bursty around window open, when every
  # user re-authenticates at once. Connection headroom matters more than
  # per-query tuning here.
  parameter {
    name         = "max_connections"
    value        = tostring(var.db_max_connections)
    apply_method = "pending-reboot"
  }
  parameter {
    name  = "log_min_duration_statement"
    value = "500" # anything slower than 500ms is worth seeing
  }

  lifecycle { create_before_destroy = true }
}

resource "aws_db_instance" "this" {
  identifier     = "${var.name_prefix}-pg"
  engine         = "postgres"
  engine_version = var.db_engine_version
  instance_class = var.db_instance_class

  allocated_storage     = var.db_allocated_storage
  max_allocated_storage = var.db_max_allocated_storage # storage autoscaling
  storage_type          = "gp3"
  storage_encrypted     = true
  kms_key_id            = aws_kms_key.this.arn

  db_name  = var.db_name
  username = var.db_username
  password = random_password.db.result
  port     = 5432

  # Survives an AZ loss with an automatic failover, no manual intervention.
  multi_az               = var.multi_az
  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.db.id]
  parameter_group_name   = aws_db_parameter_group.this.name
  publicly_accessible    = false

  backup_retention_period   = var.backup_retention_days
  backup_window             = var.backup_window
  maintenance_window        = var.maintenance_window
  copy_tags_to_snapshot     = true
  deletion_protection       = var.deletion_protection
  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.name_prefix}-pg-final"

  performance_insights_enabled          = true
  performance_insights_kms_key_id       = aws_kms_key.this.arn
  performance_insights_retention_period = 7
  monitoring_interval                   = 30
  monitoring_role_arn                   = aws_iam_role.rds_monitoring.arn
  enabled_cloudwatch_logs_exports       = ["postgresql", "upgrade"]

  auto_minor_version_upgrade = true
  apply_immediately          = false # never surprise a production window

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [password] # rotated out of band via Secrets Manager
  }

  tags = { Plane = "account" }
}

resource "aws_iam_role" "rds_monitoring" {
  name = "${var.name_prefix}-rds-monitoring"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "monitoring.rds.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "rds_monitoring" {
  role       = aws_iam_role.rds_monitoring.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonRDSEnhancedMonitoringRole"
}

resource "aws_security_group" "db" {
  name_prefix = "${var.name_prefix}-db-"
  description = "Postgres - reachable only from the app tier"
  vpc_id      = var.vpc_id

  ingress {
    description     = "Postgres from app tasks"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [var.app_security_group_id]
  }

  lifecycle { create_before_destroy = true }
  tags = { Name = "${var.name_prefix}-db" }
}

# ---------- Redis ----------

resource "random_password" "redis" {
  length  = 48
  special = false # ElastiCache AUTH tokens reject several specials
}

resource "aws_secretsmanager_secret" "redis" {
  name                    = "${var.name_prefix}/redis/auth"
  kms_key_id              = aws_kms_key.this.arn
  recovery_window_in_days = var.secret_recovery_days
}

resource "aws_secretsmanager_secret_version" "redis" {
  secret_id = aws_secretsmanager_secret.redis.id
  secret_string = jsonencode({
    auth_token = random_password.redis.result
    address    = "${aws_elasticache_replication_group.this.primary_endpoint_address}:6379"
    reader     = "${aws_elasticache_replication_group.this.reader_endpoint_address}:6379"
  })
}

resource "aws_elasticache_subnet_group" "this" {
  name       = "${var.name_prefix}-redis"
  subnet_ids = var.data_subnet_ids
}

# Unlike RDS, ElastiCache parameter groups take `name`, not `name_prefix`.
# The family is in the name so an engine upgrade creates a new group rather
# than colliding with the existing one.
resource "aws_elasticache_parameter_group" "this" {
  name   = "${var.name_prefix}-${replace(var.redis_parameter_family, ".", "-")}"
  family = var.redis_parameter_family

  # OTP challenges and session denylist entries are all short-TTL. Evicting the
  # oldest volatile key under pressure is correct here; evicting a key with no
  # TTL would not be.
  parameter {
    name  = "maxmemory-policy"
    value = "volatile-lru"
  }
}

resource "aws_elasticache_replication_group" "this" {
  replication_group_id = "${var.name_prefix}-redis"
  description          = "${var.name_prefix} OTP, session revocation, login throttle"

  engine         = "redis"
  engine_version = var.redis_engine_version
  node_type      = var.redis_node_type
  port           = 6379

  # A replica per AZ with automatic failover. Losing the primary costs seconds
  # of login availability, not a manual promotion at 10:00.
  num_cache_clusters         = var.redis_replica_count + 1
  automatic_failover_enabled = true
  multi_az_enabled           = var.multi_az

  subnet_group_name    = aws_elasticache_subnet_group.this.name
  security_group_ids   = [aws_security_group.redis.id]
  parameter_group_name = aws_elasticache_parameter_group.this.name

  at_rest_encryption_enabled = true
  kms_key_id                 = aws_kms_key.this.arn
  transit_encryption_enabled = true
  auth_token                 = random_password.redis.result

  snapshot_retention_limit = var.redis_snapshot_retention
  snapshot_window          = var.redis_snapshot_window
  maintenance_window       = var.maintenance_window
  apply_immediately        = false

  auto_minor_version_upgrade = true

  log_delivery_configuration {
    destination      = aws_cloudwatch_log_group.redis_slow.name
    destination_type = "cloudwatch-logs"
    log_format       = "json"
    log_type         = "slow-log"
  }

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [auth_token]
  }

  tags = { Plane = "account" }
}

resource "aws_cloudwatch_log_group" "redis_slow" {
  name              = "/aws/elasticache/${var.name_prefix}/slow"
  retention_in_days = 14
  kms_key_id        = aws_kms_key.this.arn
}

resource "aws_security_group" "redis" {
  name_prefix = "${var.name_prefix}-redis-"
  description = "Redis - reachable only from the app tier"
  vpc_id      = var.vpc_id

  ingress {
    description     = "Redis from app tasks"
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [var.app_security_group_id]
  }

  lifecycle { create_before_destroy = true }
  tags = { Name = "${var.name_prefix}-redis" }
}

# ---------- alarms ----------

resource "aws_cloudwatch_metric_alarm" "db_connections" {
  alarm_name          = "${var.name_prefix}-rds-connections-high"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "DatabaseConnections"
  namespace           = "AWS/RDS"
  period              = 60
  statistic           = "Maximum"
  threshold           = var.db_max_connections * 0.8
  alarm_description   = "Postgres connections above 80% of max — the app tier is opening more than the pool intends."
  treat_missing_data  = "notBreaching"
  dimensions          = { DBInstanceIdentifier = aws_db_instance.this.id }
  alarm_actions       = var.alarm_topic_arns
}

resource "aws_cloudwatch_metric_alarm" "redis_evictions" {
  alarm_name          = "${var.name_prefix}-redis-evictions"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "Evictions"
  namespace           = "AWS/ElastiCache"
  period              = 60
  statistic           = "Sum"
  threshold           = 0
  alarm_description   = "Redis is evicting keys. OTP challenges disappearing mid-flow means failed logins."
  treat_missing_data  = "notBreaching"
  dimensions          = { ReplicationGroupId = aws_elasticache_replication_group.this.id }
  alarm_actions       = var.alarm_topic_arns
}
