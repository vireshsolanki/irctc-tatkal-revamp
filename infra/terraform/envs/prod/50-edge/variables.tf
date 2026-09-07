variable "project" {
  type    = string
  default = "tatkal"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "state_bucket" {
  description = "Bucket holding every layer's state, from the bootstrap output."
  type        = string
}

variable "certificate_arn" {
  description = "ACM certificate for the HTTPS listener. Leave empty to run HTTP-only against the ALB's own AWS-provided DNS name (no ACM/Route53 needed) — set this once a real domain and cert exist."
  type        = string
  default     = ""
}

variable "app_port" {
  type    = number
  default = 8080
}

variable "access_log_bucket" {
  type    = string
  default = ""
}

variable "enable_waf" {
  type    = bool
  default = true
}

variable "waf_rate_limit" {
  type    = number
  default = 20000
}

variable "deletion_protection" {
  type    = bool
  default = true
}

variable "alarm_topic_arns" {
  type    = list(string)
  default = []
}
