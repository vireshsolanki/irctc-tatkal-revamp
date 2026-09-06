variable "name_prefix" { type = string }
variable "vpc_id" { type = string }
variable "alb_security_group_id" {
  description = "Owned by the security layer."
  type        = string
}
variable "public_subnet_ids" { type = list(string) }

variable "certificate_arn" {
  description = "ACM certificate for the HTTPS listener. Empty string runs HTTP-only on port 80 against the ALB's own AWS-provided DNS name — used when no ACM cert / Route53 zone exists yet."
  type        = string
  default     = ""
}

variable "app_port" {
  type    = number
  default = 8080
}

variable "health_check_path" {
  description = "Must be the warm-aware endpoint, not a static 200."
  type        = string
  default     = "/healthz"
}

variable "idle_timeout" {
  description = "Seconds. Booking requests are short; a long idle timeout just holds connections."
  type        = number
  default     = 60
}

variable "deregistration_delay" {
  description = "Drain time. Long enough to finish an in-flight booking."
  type        = number
  default     = 30
}

variable "ssl_policy" {
  type    = string
  default = "ELBSecurityPolicy-TLS13-1-2-2021-06"
}

variable "access_log_bucket" {
  description = "S3 bucket for ALB access logs. Empty disables logging."
  type        = string
  default     = ""
}

variable "enable_waf" {
  type    = bool
  default = true
}

variable "waf_rate_limit" {
  description = <<-EOT
    Requests per 5 minutes per IP before blocking. Deliberately high: shared
    NATs (offices, hostels, mobile carriers) put many genuine users behind one
    address, and blocking them reproduces the unfairness we are removing.
  EOT
  type        = number
  default     = 20000
}

variable "target_5xx_threshold" {
  type    = number
  default = 50
}

variable "deletion_protection" {
  type    = bool
  default = true
}

variable "alarm_topic_arns" {
  type    = list(string)
  default = []
}
