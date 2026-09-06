module "messaging" {
  source = "../../../modules/messaging"

  name_prefix                = local.name_prefix
  visibility_timeout_seconds = var.visibility_timeout_seconds
  max_receive_count          = var.max_receive_count
  alarm_topic_arns           = var.alarm_topic_arns
}
