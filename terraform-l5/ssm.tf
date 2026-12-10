resource "aws_security_group" "ssm_endpoints" {
  count       = var.enable_ssm_vpc_endpoints ? 1 : 0
  name_prefix = "${var.project_prefix}-ssm-ep-"
  vpc_id      = aws_vpc.main.id
  ingress {
    from_port       = 443
    to_port         = 443
    protocol        = "tcp"
    security_groups = [aws_security_group.app.id, aws_security_group.nat.id]
  }
  # Single-node service / interface endpoint: responses are stateful.
  # Re-evaluate before adding replication or service-initiated network flows.
  egress = []
}
resource "aws_vpc_endpoint" "ssm" {
  for_each            = var.enable_ssm_vpc_endpoints ? toset(["ssm", "ssmmessages", "ec2messages"]) : toset([])
  vpc_id              = aws_vpc.main.id
  service_name        = "com.amazonaws.${var.region}.${each.key}"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.app[*].id
  security_group_ids  = [aws_security_group.ssm_endpoints[0].id]
  private_dns_enabled = true
}
