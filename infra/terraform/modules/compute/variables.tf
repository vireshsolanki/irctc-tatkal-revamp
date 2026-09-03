variable "name_prefix" { type = string }
variable "region" { type = string }
variable "vpc_id" { type = string }
variable "app_subnet_ids" { type = list(string) }
variable "app_security_group_id" {
  description = "Owned by the security layer so data-account can reference it too."
  type        = string
}
variable "target_group_arn" { type = string }
variable "target_group_arn_suffix" { type = string }
variable "alb_arn_suffix" { type = string }

variable "image" {
  description = "Fully qualified container image, pinned by digest in prod."
  type        = string
}

variable "app_port" {
  type    = number
  default = 8080
}

# --- task sizing ---
variable "task_cpu" {
  description = "Fargate CPU units. The allocator is ~89ns/op, so tasks are bound by HTTP and TLS, not allocation."
  type        = string
  default     = "2048"
}

variable "task_memory" {
  description = "MiB. Holds the in-memory berth bitmaps plus Go heap; ~3GB covers the whole national inventory."
  type        = string
  default     = "4096"
}

variable "cpu_architecture" {
  description = "ARM64 is cheaper per vCPU and the binary is statically built."
  type        = string
  default     = "ARM64"
}

# --- capacity ---
variable "desired_count" {
  type    = number
  default = 6
}

variable "min_capacity" {
  type    = number
  default = 6
}

variable "max_capacity" {
  description = "Ceiling for the burst. Sized against 50k req/s at the measured per-task rate."
  type        = number
  default     = 120
}

variable "on_demand_base" {
  description = <<-EOT
    Guaranteed on-demand tasks before any Spot is used. This is the floor that
    must cover a Tatkal window: AWS does NOT substitute on-demand when Spot is
    unavailable, so anything above this may simply not exist at 09:55.
  EOT
  type        = number
  default     = 20
}

variable "on_demand_weight" {
  type    = number
  default = 1
}

variable "spot_weight" {
  description = "Off-window overflow. Set to 0 to disable Spot entirely."
  type        = number
  default     = 0
}

variable "requests_per_target" {
  description = "Target-tracking threshold. A safety net; the window is handled by scheduled scaling."
  type        = number
  default     = 3000
}

variable "cpu_target" {
  type    = number
  default = 60
}

variable "scheduled_actions" {
  description = <<-EOT
    Pre-scaling for the fixed Tatkal windows. Cron is UTC.
    09:30 IST = 04:00 UTC (30 min ahead, so caches warm before traffic).
    11:45 IST = 06:15 UTC (after the non-AC window closes).
  EOT
  type = map(object({
    schedule     = string
    min_capacity = number
    max_capacity = number
  }))
  default = {
    "window-scale-up" = {
      schedule     = "cron(0 4 * * ? *)"
      min_capacity = 60
      max_capacity = 120
    }
    "window-scale-down" = {
      schedule     = "cron(15 6 * * ? *)"
      min_capacity = 6
      max_capacity = 40
    }
  }
}

# --- app config ---
variable "dynamodb_table_name" { type = string }
variable "dynamodb_table_arn" { type = string }
variable "snapshot_bucket" { type = string }
variable "snapshot_bucket_arn" { type = string }
variable "sqs_queue_url" { type = string }
variable "sqs_dlq_url" { type = string }
variable "sqs_queue_arns" { type = list(string) }
variable "sqs_max_receive" {
  type    = number
  default = 5
}
variable "seed_dir" {
  type    = string
  default = "/app/testdata/trains-prod"
}
variable "order_policy" {
  type    = string
  default = "randomised"

  validation {
    condition     = contains(["arrival", "randomised"], var.order_policy)
    error_message = "order_policy must be arrival or randomised."
  }
}
variable "wave_size" {
  description = <<-EOT
    Admission wave size. MUST be small relative to the berths available in a
    shard: a wave larger than the quota consumes all inventory in wave one and
    randomised ordering then changes nothing. Measured: winners from the
    earliest 10% of arrivals fell 100% -> 11.4% as this shrank.
  EOT
  type        = number
  default     = 4
}
variable "wave_every_ms" {
  description = "Wave interval. Must be non-zero, or the gate admits everyone and ordering is inert."
  type        = number
  default     = 200

  validation {
    condition     = var.wave_every_ms > 0
    error_message = "wave_every_ms must be > 0; at 0 the admission gate admits everyone and randomised ordering silently does nothing."
  }
}
variable "db_max_open_conns" {
  type    = number
  default = 20
}
variable "db_max_idle_conns" {
  type    = number
  default = 10
}
variable "redis_prefix" {
  type    = string
  default = "tatkal"
}
variable "app_origin" {
  type    = string
  default = ""
}
variable "extra_environment" {
  description = "Additional non-secret env vars."
  type        = map(string)
  default     = {}
}
variable "secret_env" {
  description = "Env var name -> Secrets Manager ARN (optionally with :json-key::)."
  type        = map(string)
  default     = {}
}
variable "secret_arns" {
  description = "Secret ARNs the execution role may read."
  type        = list(string)
  default     = []
}
variable "kms_key_arns" {
  description = "KMS keys the task and execution roles may use."
  type        = list(string)
  default     = []
}

# --- operational ---
variable "warmup_seconds" {
  description = "Grace before health checks count. A cold task loads its S3 snapshot and replays the stream first."
  type        = number
  default     = 120
}
variable "stop_timeout" {
  description = "SIGTERM grace. Must exceed settlement drain."
  type        = number
  default     = 60
}
variable "log_retention_days" {
  type    = number
  default = 30
}
variable "metric_namespace" {
  type    = string
  default = "Tatkal"
}
variable "enable_execute_command" {
  description = "ECS Exec for debugging. Audited via the exec log group."
  type        = bool
  default     = false
}
