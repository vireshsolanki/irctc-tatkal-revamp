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

module "account" {
  source = "../../../modules/data-account"

  name_prefix           = local.name_prefix
  vpc_id                = data.terraform_remote_state.network.outputs.vpc_id
  data_subnet_ids       = data.terraform_remote_state.network.outputs.data_subnet_ids
  app_security_group_id = data.terraform_remote_state.security.outputs.app_security_group_id

  multi_az            = var.multi_az
  db_instance_class   = var.db_instance_class
  db_max_connections  = var.db_max_connections
  redis_node_type     = var.redis_node_type
  redis_replica_count = var.redis_replica_count
  deletion_protection = var.deletion_protection
  alarm_topic_arns    = var.alarm_topic_arns
}
