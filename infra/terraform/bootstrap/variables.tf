variable "project" {
  description = "Project slug used to prefix every resource name."
  type        = string
  default     = "tatkal"
}

variable "region" {
  description = "AWS region. ap-south-1 (Mumbai) keeps latency low for Indian users."
  type        = string
  default     = "ap-south-1"
}

variable "account_alias" {
  description = "Short account identifier, so state bucket names stay globally unique."
  type        = string
}

variable "default_tags" {
  description = "Tags applied to every resource in this layer."
  type        = map(string)
  default = {
    Project   = "tatkal"
    ManagedBy = "terraform"
    Layer     = "bootstrap"
  }
}
