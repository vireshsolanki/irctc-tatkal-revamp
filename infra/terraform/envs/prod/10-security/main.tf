data "terraform_remote_state" "network" {
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "prod/00-network/terraform.tfstate"
    region = var.region
  }
}

module "security" {
  source = "../../../modules/security"

  name_prefix = local.name_prefix
  vpc_id      = data.terraform_remote_state.network.outputs.vpc_id
  vpc_cidr    = data.terraform_remote_state.network.outputs.vpc_cidr
  app_port    = var.app_port
}
