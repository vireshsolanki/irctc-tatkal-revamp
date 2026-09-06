output "table_name" { value = aws_dynamodb_table.tatkal.name }
output "table_arn" { value = aws_dynamodb_table.tatkal.arn }
output "stream_arn" { value = aws_dynamodb_table.tatkal.stream_arn }
output "snapshot_bucket" { value = aws_s3_bucket.snapshots.id }
output "snapshot_bucket_arn" { value = aws_s3_bucket.snapshots.arn }
output "kms_key_arn" { value = aws_kms_key.this.arn }
