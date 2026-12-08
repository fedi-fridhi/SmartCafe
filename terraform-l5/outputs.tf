output "application_url" {
  value       = "http://${aws_lb.public.dns_name}"
  description = "Accessible only from allowed_demo_cidr; HTTP for classroom only"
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
  value = aws_instance.app.id
}
output "nat_instance_id" {
  value = aws_instance.nat.id
}
output "vpc_id" {
  value = aws_vpc.main.id
}
output "ssm_session_hint" {
  value = "After IAM allows ssm:StartSession: aws ssm start-session --region ${var.region} --target ${aws_instance.app.id}"
}
output "nat_public_ip_for_ssh_bastion" {
  value = aws_instance.nat.public_ip
}
output "private_app_ip" {
  value = aws_instance.app.private_ip
}
output "elasticache_endpoint" {
  value = var.enable_elasticache ? "${aws_elasticache_cluster.redis[0].cache_nodes[0].address}:6379" : null
}
