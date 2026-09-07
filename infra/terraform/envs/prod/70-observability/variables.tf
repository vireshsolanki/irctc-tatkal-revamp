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

variable "alert_emails" {
  description = "Each address must confirm the SNS subscription by email."
  type        = list(string)
  default     = []
}

variable "min_reject_ratio" {
  type    = number
  default = 0.5
}
