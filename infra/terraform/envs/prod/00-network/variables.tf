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

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "availability_zones" {
  type    = list(string)
  default = ["ap-south-1a", "ap-south-1b", "ap-south-1c"]
}

variable "az_count" {
  type    = number
  default = 3
}

variable "single_nat_gateway" {
  description = "Cost-conscious test-session opt-in. Not the production default."
  type        = bool
  default     = false
}

variable "enable_flow_logs" {
  description = "Cost-conscious test-session opt-out. Not the production default."
  type        = bool
  default     = true
}
