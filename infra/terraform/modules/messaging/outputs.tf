output "queue_url" { value = aws_sqs_queue.settlement.id }
output "queue_arn" { value = aws_sqs_queue.settlement.arn }
output "queue_name" { value = aws_sqs_queue.settlement.name }
output "dlq_url" { value = aws_sqs_queue.settlement_dlq.id }
output "dlq_arn" { value = aws_sqs_queue.settlement_dlq.arn }
output "dlq_name" { value = aws_sqs_queue.settlement_dlq.name }
output "kms_key_arn" { value = aws_kms_key.this.arn }
