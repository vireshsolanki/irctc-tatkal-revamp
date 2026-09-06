output "db_endpoint" { value = aws_db_instance.this.endpoint }
output "db_secret_arn" {
  description = "Secrets Manager ARN holding the DATABASE_URL. Injected into the task, never rendered into state consumers."
  value       = aws_secretsmanager_secret.db.arn
}
output "redis_primary_endpoint" { value = aws_elasticache_replication_group.this.primary_endpoint_address }
output "redis_reader_endpoint" { value = aws_elasticache_replication_group.this.reader_endpoint_address }
output "redis_secret_arn" { value = aws_secretsmanager_secret.redis.arn }
output "kms_key_arn" { value = aws_kms_key.this.arn }
output "db_security_group_id" { value = aws_security_group.db.id }
output "redis_security_group_id" { value = aws_security_group.redis.id }
