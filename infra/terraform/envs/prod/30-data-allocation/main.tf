module "allocation" {
  source = "../../../modules/data-allocation"

  name_prefix         = local.name_prefix
  account_alias       = var.account_alias
  warm_read_units     = var.warm_read_units
  warm_write_units    = var.warm_write_units
  deletion_protection = var.deletion_protection
  alarm_topic_arns    = var.alarm_topic_arns
}
