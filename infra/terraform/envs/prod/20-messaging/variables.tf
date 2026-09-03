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

variable "visibility_timeout_seconds" {
  type    = number
  default = 120
}

variable "max_receive_count" {
  type    = number
  default = 5
}

variable "alarm_topic_arns" {
  type    = list(string)
  default = []
}
