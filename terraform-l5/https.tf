resource "aws_lb_listener" "https" {
  count             = var.enable_https ? 1 : 0
  load_balancer_arn = aws_lb.public.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = var.acm_certificate_arn
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app.arn
  }
  lifecycle {
    precondition {
      condition     = var.acm_certificate_arn != null && var.public_domain != null
      error_message = "HTTPS requires an existing ACM certificate and matching DNS name."
    }
  }
}
resource "aws_vpc_security_group_ingress_rule" "alb_https" {
  for_each          = var.enable_https ? setunion(toset([local.demo_cidr]), var.demo_extra_cidrs) : toset([])
  security_group_id = aws_security_group.alb.id
  cidr_ipv4         = each.value
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}
