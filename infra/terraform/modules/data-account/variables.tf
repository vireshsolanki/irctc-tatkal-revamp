variable "name_prefix" { type = string }
variable "vpc_id" { type = string }
variable "data_subnet_ids" {
  description = "Private data subnets, one per AZ."
  type        = list(string)
}
variable "app_security_group_id" {
  description = "Only this SG may reach Postgres and Redis."
  type        = string
}

variable "multi_az" {
  description = "Multi-AZ with automatic failover. Never false in prod."
  type        = bool
  default     = true
}

# --- Postgres ---
variable "db_engine_version" {
  description = "RDS deprecates minor versions over time; verify with `aws rds describe-db-engine-versions --engine postgres` before relying on this default."
  type        = string
  default     = "16.15" # 16.4 was deprecated in ap-south-1 as of 2026-09
}
variable "db_parameter_family" {
  type    = string
  default = "postgres16"
}
variable "db_instance_class" {
  description = "The account plane is not the hot path; size for connection count, not booking throughput."
  type        = string
  default     = "db.r6g.xlarge"
}
variable "db_allocated_storage" {
  type    = number
  default = 200
}
variable "db_max_allocated_storage" {
  description = "Storage autoscaling ceiling."
  type        = number
  default     = 1000
}
variable "db_name" {
  type    = string
  default = "tatkal"
}
variable "db_username" {
  type    = string
  default = "tatkal"
}
variable "db_max_connections" {
  description = "Must exceed (task count x DATABASE_MAX_OPEN_CONNS) with headroom."
  type        = number
  default     = 2000
}
variable "backup_retention_days" {
  type    = number
  default = 14
}
variable "backup_window" {
  description = "UTC. 18:00-19:00 UTC is 23:30-00:30 IST — after both Tatkal windows."
  type        = string
  default     = "18:00-19:00"
}
variable "maintenance_window" {
  description = "UTC, well away from 04:00 (09:30 IST) when scheduled scaling runs."
  type        = string
  default     = "sun:19:30-sun:20:30"
}

# --- Redis ---
variable "redis_engine_version" {
  type    = string
  default = "7.1"
}
variable "redis_parameter_family" {
  type    = string
  default = "redis7"
}
variable "redis_node_type" {
  type    = string
  default = "cache.r7g.large"
}
variable "redis_replica_count" {
  description = "Replicas in addition to the primary. Two gives an AZ each."
  type        = number
  default     = 2

  validation {
    condition     = var.redis_replica_count >= 1
    error_message = "At least one replica is required for automatic failover."
  }
}
variable "redis_snapshot_retention" {
  type    = number
  default = 7
}
variable "redis_snapshot_window" {
  type    = string
  default = "17:00-18:00"
}

variable "deletion_protection" {
  type    = bool
  default = true
}
variable "secret_recovery_days" {
  type    = number
  default = 30
}
variable "alarm_topic_arns" {
  type    = list(string)
  default = []
}
