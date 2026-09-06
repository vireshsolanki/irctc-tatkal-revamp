variable "name_prefix" { type = string }
variable "account_alias" {
  description = "Short account id — S3 bucket names are globally unique."
  type        = string
}

variable "warm_read_units" {
  description = <<-EOT
    Instantaneous read units the table must sustain without ramping.
    Reads are served from the projection, so this covers cold-start replay
    and PNR lookups rather than the booking burst itself.
  EOT
  type        = number
  default     = 40000

  validation {
    condition     = var.warm_read_units >= 12000
    error_message = "Below the 12,000 on-demand default there is no point setting it."
  }
}

variable "warm_write_units" {
  description = <<-EOT
    Instantaneous write units. Sizing: only requests that pass the in-memory
    tier-1 filter reach DynamoDB, and a train's Tatkal quota is ~100 berths —
    so successful writes are in the hundreds, not the tens of thousands. The
    headroom here is for failed conditional writes (lost CAS races) plus
    idempotency claims, which DO scale with request volume.
  EOT
  type        = number
  default     = 20000

  validation {
    condition     = var.warm_write_units >= 4000
    error_message = "4,000 is the on-demand default; anything lower is a no-op."
  }
}

variable "snapshot_retention_days" {
  description = "How long cold-start snapshots are kept."
  type        = number
  default     = 14
}

variable "deletion_protection" {
  description = "Block accidental table deletion. Always true in prod."
  type        = bool
  default     = true
}

variable "alarm_topic_arns" {
  description = "SNS topics notified on throttling or system errors."
  type        = list(string)
  default     = []
}
