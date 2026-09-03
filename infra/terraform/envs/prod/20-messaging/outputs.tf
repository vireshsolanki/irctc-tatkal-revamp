output "queue_url" { value = module.messaging.queue_url }
output "queue_arn" { value = module.messaging.queue_arn }
output "dlq_url" { value = module.messaging.dlq_url }
output "dlq_arn" { value = module.messaging.dlq_arn }
output "kms_key_arn" { value = module.messaging.kms_key_arn }
