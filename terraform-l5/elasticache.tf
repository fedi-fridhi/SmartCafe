resource "aws_security_group" "elasticache" {
  count       = var.enable_elasticache || var.enable_secure_elasticache ? 1 : 0
  name_prefix = "${var.project_prefix}-redis-"
  vpc_id      = aws_vpc.main.id
  ingress {
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [aws_security_group.app.id]
  }
  # Single-node service / interface endpoint: responses are stateful.
  # Re-evaluate before adding replication or service-initiated network flows.
  egress = []
  tags   = { Name = "${var.project_prefix}-elasticache-sg" }
}

resource "aws_elasticache_subnet_group" "redis" {
  count      = var.enable_elasticache || var.enable_secure_elasticache ? 1 : 0
  name       = "${var.project_prefix}-redis-subnets"
  subnet_ids = aws_subnet.app[*].id
}

resource "aws_elasticache_cluster" "redis" {
  count                = var.enable_elasticache ? 1 : 0
  cluster_id           = "${var.project_prefix}-redis"
  engine               = "redis"
  node_type            = "cache.t3.micro"
  num_cache_nodes      = 1
  parameter_group_name = "default.redis7"
  port                 = 6379
  subnet_group_name    = aws_elasticache_subnet_group.redis[0].name
  security_group_ids   = [aws_security_group.elasticache[0].id]
  tags                 = { Name = "${var.project_prefix}-redis" }
}

resource "random_password" "redis" {
  count   = var.enable_secure_elasticache ? 1 : 0
  length  = 48
  special = false
}

resource "aws_elasticache_replication_group" "secure" {
  count                      = var.enable_secure_elasticache ? 1 : 0
  replication_group_id       = "${var.project_prefix}-tls"
  description                = "SmartCafe catalogue and Socket.IO"
  engine                     = "redis"
  engine_version             = "7.1"
  node_type                  = "cache.t3.micro"
  num_cache_clusters         = 1
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  auth_token                 = random_password.redis[0].result
  subnet_group_name          = aws_elasticache_subnet_group.redis[0].name
  security_group_ids         = [aws_security_group.elasticache[0].id]
}

locals {
  redis_endpoint = var.enable_secure_elasticache ? aws_elasticache_replication_group.secure[0].primary_endpoint_address : (var.enable_elasticache ? aws_elasticache_cluster.redis[0].cache_nodes[0].address : null)
  redis_url      = var.enable_secure_elasticache ? "rediss://:${random_password.redis[0].result}@${local.redis_endpoint}:6379" : (var.enable_elasticache ? "redis://${local.redis_endpoint}:6379" : "")
}
