# HTTP-only classroom demo. S3 and SSM remain external; restore latest RDS snapshot.
data "aws_db_snapshot" "demo_latest" {
  db_instance_identifier = "${var.project_prefix}-mysql"
  snapshot_type          = "manual"
  most_recent            = true
}
data "http" "demo_ip" {
  url = "https://checkip.amazonaws.com/"
  lifecycle {
    postcondition {
      condition     = can(cidrnetmask("${trimspace(self.response_body)}/32"))
      error_message = "Cannot determine demo IPv4."
    }
  }
}
variable "demo_extra_cidrs" {
  type        = set(string)
  default     = []
  description = "Additional IPv4 addresses for HTTP demo."

  validation {
    condition = alltrue([
      for c in var.demo_extra_cidrs :
      c == "0.0.0.0/0" || (can(cidrnetmask(c)) && endswith(c, "/32"))
    ])

    error_message = "Use IPv4 /32 or 0.0.0.0/0."
  }
}
locals {
  demo_cidr = "${trimspace(data.http.demo_ip.response_body)}/32"
  demo_url  = "http://${aws_lb.public.dns_name}"
}
resource "aws_vpc_security_group_ingress_rule" "alb_http_extra" {
  for_each          = setsubtract(var.demo_extra_cidrs, toset([local.demo_cidr]))
  security_group_id = aws_security_group.alb.id
  description       = "HTTP classroom demo participant"
  cidr_ipv4         = each.value
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
}
resource "terraform_data" "demo_ready" {
  triggers_replace = [local.demo_url, aws_instance.app[0].id]
  depends_on       = [aws_lb_listener.http, aws_lb_target_group_attachment.app, aws_vpc_security_group_ingress_rule.alb_http, aws_vpc_security_group_egress_rule.alb_app]
  provisioner "local-exec" {
    interpreter = ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command"]
    command     = "& '${abspath(path.module)}/scripts/demo-ready.ps1' -TargetGroup '${aws_lb_target_group.app.arn}' -Region '${var.region}' -Url '${local.demo_url}'"
  }
}