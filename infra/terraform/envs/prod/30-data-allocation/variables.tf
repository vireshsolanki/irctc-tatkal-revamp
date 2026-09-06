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

variable "account_alias" { type = string }

variable "warm_read_units" {
  type    = number
  default = 40000
}

variable "warm_write_units" {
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
