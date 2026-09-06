data "terraform_remote_state" "network" {
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "prod/00-network/terraform.tfstate"
    region = var.region
  }
}
data "terraform_remote_state" "security" {
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "prod/10-security/terraform.tfstate"
    region = var.region
  }
}
data "terraform_remote_state" "messaging" {
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "prod/20-messaging/terraform.tfstate"
    region = var.region
  }
}
data "terraform_remote_state" "allocation" {
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "prod/30-data-allocation/terraform.tfstate"
    region = var.region
  }
}
data "terraform_remote_state" "account" {
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "prod/40-data-account/terraform.tfstate"
    region = var.region
  }
}
data "terraform_remote_state" "edge" {
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "prod/50-edge/terraform.tfstate"
    region = var.region
  }
}

module "compute" {
  source = "../../../modules/compute"

  name_prefix             = local.name_prefix
  region                  = var.region
  vpc_id                  = data.terraform_remote_state.network.outputs.vpc_id
  app_subnet_ids          = data.terraform_remote_state.network.outputs.app_subnet_ids
  app_security_group_id   = data.terraform_remote_state.security.outputs.app_security_group_id
  target_group_arn        = data.terraform_remote_state.edge.outputs.target_group_arn
  target_group_arn_suffix = data.terraform_remote_state.edge.outputs.target_group_arn_suffix
  alb_arn_suffix          = data.terraform_remote_state.edge.outputs.alb_arn_suffix

  image = var.image

  dynamodb_table_name = data.terraform_remote_state.allocation.outputs.table_name
  dynamodb_table_arn  = data.terraform_remote_state.allocation.outputs.table_arn
  snapshot_bucket     = data.terraform_remote_state.allocation.outputs.snapshot_bucket
  snapshot_bucket_arn = data.terraform_remote_state.allocation.outputs.snapshot_bucket_arn

  sqs_queue_url = data.terraform_remote_state.messaging.outputs.queue_url
  sqs_dlq_url   = data.terraform_remote_state.messaging.outputs.dlq_url
  sqs_queue_arns = [
    data.terraform_remote_state.messaging.outputs.queue_arn,
    data.terraform_remote_state.messaging.outputs.dlq_arn,
  ]

  # Secrets are injected by ARN at task start. They never enter the task
  # definition, the plan output, or this layer's state.
  secret_env = {
    DATABASE_URL        = "${data.terraform_remote_state.account.outputs.db_secret_arn}:url::"
    REDIS_ADDR          = "${data.terraform_remote_state.account.outputs.redis_secret_arn}:address::"
    REDIS_PASSWORD      = "${data.terraform_remote_state.account.outputs.redis_secret_arn}:auth_token::"
    TATKAL_ADMIN_KEY    = "${var.app_secret_arn}:admin_key::"
    TOKEN_SIGNING_KEY   = "${var.app_secret_arn}:token_signing_key::"
    PAYMENT_SIGNING_KEY = "${var.app_secret_arn}:payment_signing_key::"
    JWT_SECRET          = "${var.app_secret_arn}:jwt_secret::"
  }

  secret_arns = [
    data.terraform_remote_state.account.outputs.db_secret_arn,
    data.terraform_remote_state.account.outputs.redis_secret_arn,
    var.app_secret_arn,
  ]

  kms_key_arns = [
    data.terraform_remote_state.allocation.outputs.kms_key_arn,
    data.terraform_remote_state.account.outputs.kms_key_arn,
    data.terraform_remote_state.messaging.outputs.kms_key_arn,
  ]

  order_policy      = var.order_policy
  wave_size         = var.wave_size
  wave_every_ms     = var.wave_every_ms
  seed_dir          = var.seed_dir
  app_origin        = var.app_origin
  cpu_architecture  = var.cpu_architecture
  task_cpu          = var.task_cpu
  task_memory       = var.task_memory
  desired_count     = var.desired_count
  min_capacity      = var.min_capacity
  max_capacity      = var.max_capacity
  on_demand_base    = var.on_demand_base
  spot_weight       = var.spot_weight
  scheduled_actions = var.scheduled_actions
}
