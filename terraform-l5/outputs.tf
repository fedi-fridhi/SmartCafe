output "application_url" {
  value       = var.public_app_url
  description = "HTTPS origin; configure DNS to point at the ALB"
}
output "rds_endpoint_private" {
  value = aws_db_instance.mysql.address
}
output "rds_publicly_accessible" {
  value = aws_db_instance.mysql.publicly_accessible
}
output "rds_backup_retention_days" {
  value = aws_db_instance.mysql.backup_retention_period
}
output "s3_product_images_bucket" {
  value = var.s3_photos_bucket
}
output "s3_release_bucket" {
  value = var.s3_deploy_bucket
}
output "app_instance_id" {
  value = try(aws_instance.app[0].id, null)
}
output "nat_instance_id" {
  value = aws_instance.nat.id
}
output "vpc_id" {
  value = aws_vpc.main.id
}
output "ssm_session_hint" {
  value = "List managed instances: aws ssm describe-instance-information --region ${var.region}; then aws ssm start-session --target INSTANCE_ID --region ${var.region}"
}
output "nat_public_ip_for_ssh_bastion" {
  value = aws_instance.nat.public_ip
}
output "private_app_ip" {
  value = try(aws_instance.app[0].private_ip, null)
}
output "elasticache_endpoint" {
  value = local.redis_endpoint == null ? null : "${local.redis_endpoint}:6379"
}

output "alb_dns_name" {
  value = aws_lb.public.dns_name
}
output "app_asg_name" {
  value = try(aws_autoscaling_group.app[0].name, null)
}
