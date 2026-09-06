data "terraform_remote_state" "allocation" {
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "prod/30-data-allocation/terraform.tfstate"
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
data "terraform_remote_state" "compute" {
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "prod/60-compute/terraform.tfstate"
    region = var.region
  }
}

module "observability" {
  source = "../../../modules/observability"

  name_prefix         = local.name_prefix
  region              = var.region
  alert_emails        = var.alert_emails
  min_reject_ratio    = var.min_reject_ratio
  dynamodb_table_name = data.terraform_remote_state.allocation.outputs.table_name
  alb_arn_suffix      = data.terraform_remote_state.edge.outputs.alb_arn_suffix
  ecs_cluster_name    = data.terraform_remote_state.compute.outputs.cluster_name
  ecs_service_name    = data.terraform_remote_state.compute.outputs.service_name
}
