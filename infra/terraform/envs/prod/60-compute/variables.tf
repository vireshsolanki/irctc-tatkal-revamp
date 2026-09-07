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

variable "image" {
  description = "Container image. Pin by digest in prod, not by tag."
  type        = string
}

variable "app_secret_arn" {
  description = "Secrets Manager secret holding admin_key, token_signing_key, payment_signing_key, jwt_secret."
  type        = string
}

variable "order_policy" {
  type    = string
  default = "randomised"
}

variable "wave_size" {
  type    = number
  default = 4
}

variable "wave_every_ms" {
  type    = number
  default = 200
}

variable "seed_dir" {
  type    = string
  default = "/app/testdata/trains-prod"
}

variable "app_origin" {
  type    = string
  default = ""
}

variable "cpu_architecture" {
  type    = string
  default = "ARM64"
}

variable "task_cpu" {
  type    = string
  default = "2048"
}

variable "task_memory" {
  type    = string
  default = "4096"
}

variable "desired_count" {
  type    = number
  default = 6
}

variable "min_capacity" {
  type    = number
  default = 6
}

variable "max_capacity" {
  type    = number
  default = 120
}

variable "on_demand_base" {
  type    = number
  default = 20
}

variable "spot_weight" {
  type    = number
  default = 0
}

variable "scheduled_actions" {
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
