variable "name_prefix" {
  description = "Prefix for every resource name, e.g. tatkal-prod."
  type        = string
}

variable "region" {
  description = "AWS region, used to build VPC endpoint service names."
  type        = string
}

variable "vpc_cidr" {
  description = "VPC CIDR. /16 leaves room for a large ECS fleet at peak."
  type        = string
  default     = "10.40.0.0/16"

  validation {
    condition     = tonumber(split("/", var.vpc_cidr)[1]) <= 18
    error_message = "vpc_cidr must be /18 or larger; task ENIs at 50k concurrency need the address space."
  }
}

variable "availability_zones" {
  description = "Candidate AZs. The first az_count are used."
  type        = list(string)
}

variable "az_count" {
  description = "How many AZs to span. Three is the minimum for real HA."
  type        = number
  default     = 3

  validation {
    condition     = var.az_count >= 3
    error_message = "az_count must be at least 3 — two AZs cannot survive one failure with quorum intact."
  }
}

variable "interface_endpoints" {
  description = "Interface VPC endpoints, keeping control-plane traffic off the NAT."
  type        = list(string)
  default = [
    "ecr.api", "ecr.dkr", "logs", "secretsmanager", "sqs", "ssm", "monitoring",
  ]
}

variable "single_nat_gateway" {
  description = "Cost-conscious opt-in for a short test session: one shared NAT instead of one per AZ. Never the production default — a shared NAT is a single point of failure across the whole VPC."
  type        = bool
  default     = false
}

variable "enable_flow_logs" {
  description = "Log rejected traffic to CloudWatch."
  type        = bool
  default     = true
}

variable "flow_log_retention_days" {
  description = "Flow log retention."
  type        = number
  default     = 30
}
