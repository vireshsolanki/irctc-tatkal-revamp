variable "name_prefix" { type = string }
variable "region" { type = string }
variable "alert_emails" {
  description = "Subscribed to the alerts topic. Each address must confirm by email."
  type        = list(string)
  default     = []
}
variable "metric_namespace" {
  type    = string
  default = "Tatkal"
}
variable "min_reject_ratio" {
  description = "Tier 1 should reject the overwhelming majority of peak traffic."
  type        = number
  default     = 0.5
}
variable "dynamodb_table_name" { type = string }
variable "alb_arn_suffix" { type = string }
variable "ecs_cluster_name" { type = string }
variable "ecs_service_name" { type = string }
