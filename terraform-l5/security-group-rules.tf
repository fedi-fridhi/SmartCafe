# Standalone rules avoid circular ALB/App/DB dependencies.
# Preserve SG IDs. Existing inline rules must be imported/reconciled before apply.
resource "aws_vpc_security_group_ingress_rule" "alb_http" {
  security_group_id = aws_security_group.alb.id
  description       = "HTTP redirect to HTTPS only"
  cidr_ipv4         = var.allowed_demo_cidr
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
}
resource "aws_vpc_security_group_ingress_rule" "alb_https" {
  security_group_id = aws_security_group.alb.id
  description       = "HTTPS for authorized clients"
  cidr_ipv4         = var.allowed_demo_cidr
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}
resource "aws_vpc_security_group_egress_rule" "alb_app" {
  security_group_id            = aws_security_group.alb.id
  description                  = "Nginx and target health check"
  referenced_security_group_id = aws_security_group.app.id
  ip_protocol                  = "tcp"
  from_port                    = 8080
  to_port                      = 8080
}
resource "aws_vpc_security_group_ingress_rule" "app_alb" {
  security_group_id            = aws_security_group.app.id
  description                  = "Nginx via ALB only"
  referenced_security_group_id = aws_security_group.alb.id
  ip_protocol                  = "tcp"
  from_port                    = 8080
  to_port                      = 8080
}
resource "aws_vpc_security_group_ingress_rule" "app_ssh_recovery" {
  count                        = var.enable_ssh_recovery ? 1 : 0
  security_group_id            = aws_security_group.app.id
  description                  = "Temporary SSH from recovery NAT only"
  referenced_security_group_id = aws_security_group.nat.id
  ip_protocol                  = "tcp"
  from_port                    = 22
  to_port                      = 22
}
resource "aws_vpc_security_group_egress_rule" "app_mysql" {
  security_group_id            = aws_security_group.app.id
  description                  = "MySQL to private RDS only"
  referenced_security_group_id = aws_security_group.db.id
  ip_protocol                  = "tcp"
  from_port                    = 3306
  to_port                      = 3306
}
resource "aws_vpc_security_group_egress_rule" "app_redis" {
  count                        = var.enable_elasticache || var.enable_secure_elasticache ? 1 : 0
  security_group_id            = aws_security_group.app.id
  description                  = "Redis to private ElastiCache only"
  referenced_security_group_id = aws_security_group.elasticache[0].id
  ip_protocol                  = "tcp"
  from_port                    = 6379
  to_port                      = 6379
}
resource "aws_vpc_security_group_egress_rule" "app_ssm" {
  count                        = var.enable_ssm_vpc_endpoints ? 1 : 0
  security_group_id            = aws_security_group.app.id
  description                  = "HTTPS to Systems Manager interface endpoints"
  referenced_security_group_id = aws_security_group.ssm_endpoints[0].id
  ip_protocol                  = "tcp"
  from_port                    = 443
  to_port                      = 443
}
resource "aws_vpc_security_group_egress_rule" "app_external" {
  for_each          = local.outbound_ports
  security_group_id = aws_security_group.app.id
  description       = "External HTTPS, optional HTTP bootstrap and configured SMTP TCP ${each.value}"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = tonumber(each.value)
  to_port           = tonumber(each.value)
}
