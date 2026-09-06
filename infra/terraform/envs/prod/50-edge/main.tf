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

module "edge" {
  source = "../../../modules/edge"

  name_prefix           = local.name_prefix
  vpc_id                = data.terraform_remote_state.network.outputs.vpc_id
  public_subnet_ids     = data.terraform_remote_state.network.outputs.public_subnet_ids
  alb_security_group_id = data.terraform_remote_state.security.outputs.alb_security_group_id

  certificate_arn     = var.certificate_arn
  app_port            = var.app_port
  access_log_bucket   = var.access_log_bucket
  enable_waf          = var.enable_waf
  waf_rate_limit      = var.waf_rate_limit
  deletion_protection = var.deletion_protection
  alarm_topic_arns    = var.alarm_topic_arns
}
