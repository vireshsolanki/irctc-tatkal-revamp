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

variable "multi_az" {
  type    = bool
  default = true
}

variable "db_instance_class" {
  type    = string
  default = "db.r6g.xlarge"
}

variable "db_max_connections" {
  type    = number
  default = 2000
}

variable "redis_node_type" {
  type    = string
  default = "cache.r7g.large"
}

variable "redis_replica_count" {
  type    = number
  default = 2
}

variable "deletion_protection" {
  type    = bool
  default = true
}

variable "alarm_topic_arns" {
  type    = list(string)
  default = []
}
