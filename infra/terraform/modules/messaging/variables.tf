variable "name_prefix" { type = string }

variable "visibility_timeout_seconds" {
  description = "Must exceed the worst-case settlement time, or a slow payment gets processed twice."
  type        = number
  default     = 120
}

variable "retention_seconds" {
  type    = number
  default = 345600 # 4 days
}

variable "dlq_retention_seconds" {
  description = "Long, so a failed settlement is still investigable days later."
  type        = number
  default     = 1209600 # 14 days
}

variable "max_receive_count" {
  description = "Attempts before a message is parked in the DLQ."
  type        = number
  default     = 5
}

variable "max_message_age_seconds" {
  description = "Alarm when the oldest queued settlement is older than this."
  type        = number
  default     = 300
}

variable "alarm_topic_arns" {
  type    = list(string)
  default = []
}
