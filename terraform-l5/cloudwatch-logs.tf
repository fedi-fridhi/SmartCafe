# L6: no IAM mutations; existing Learner Lab instance profile is required.
locals {
  l6_log_files = {
    backend        = "/var/log/smartcafe-l6/backend.jsonl"
    frontend       = "/var/log/smartcafe-l6/frontend.jsonl"
    "nginx/access" = "/var/log/nginx/smartcafe-access.log"
    "nginx/error"  = "/var/log/smartcafe-l6/nginx-error.jsonl"
    system         = "/var/log/smartcafe-l6/system.jsonl"
    bootstrap      = "/var/log/smartcafe-l6/bootstrap.jsonl"
  }
  l6_agent_config = jsonencode(merge({
    agent = { region = var.region, run_as_user = "root" }
    logs = { force_flush_interval = 5, logs_collected = { files = { collect_list = [
      for name, group in aws_cloudwatch_log_group.l6 : {
        file_path       = local.l6_log_files[name]
        log_group_name  = group.name
        log_stream_name = "{instance_id}"
      }
    ] } } }
  }, var.enable_guest_metrics ? { metrics = { namespace = "SmartCafe/${var.project_prefix}/Host", append_dimensions = var.enable_asg ? tomap({ AutoScalingGroupName = "$${aws:AutoScalingGroupName}" }) : tomap({ InstanceId = "$${aws:InstanceId}" }), aggregation_dimensions = var.enable_asg ? [["AutoScalingGroupName"]] : [["InstanceId"]], metrics_collected = { mem = { measurement = ["mem_used_percent"], metrics_collection_interval = 60 }, disk = { measurement = ["used_percent"], resources = ["/"], metrics_collection_interval = 60 } } } } : {}))
}
variable "l6_log_retention_days" {
  type        = number
  default     = 7
  description = "CloudWatch Logs retention in days."
  validation {
    condition     = contains([1, 3, 5, 7, 14, 30, 60, 90], var.l6_log_retention_days)
    error_message = "Choose an AWS-supported retention period between 1 and 90 days."
  }
}
resource "aws_cloudwatch_log_group" "l6" {
  for_each          = var.enable_cloudwatch_monitoring ? local.l6_log_files : {}
  name              = "/${var.project_prefix}/l6/${each.key}"
  retention_in_days = var.l6_log_retention_days
}
locals {
  l6_bootstrap = var.enable_cloudwatch_monitoring ? base64gzip(templatefile("${path.module}/l6/install-logging.sh.tftpl", {
    agent_config_b64 = base64encode(local.l6_agent_config)
    exporter_b64     = base64encode(file("${path.module}/l6/journal-export.py"))
  })) : ""
}
output "l6_region" {
  value = var.region
}
output "l6_log_groups" {
  value = { for name, group in aws_cloudwatch_log_group.l6 : name => group.name }
}
output "l6_target_group_arn" {
  value = aws_lb_target_group.app.arn
}
output "l6_alb_arn" {
  value = aws_lb.public.arn
}
output "l6_db_identifier" {
  value = aws_db_instance.mysql.identifier
}
output "l6_security_groups" {
  value = { alb = aws_security_group.alb.id, app = aws_security_group.app.id, db = aws_security_group.db.id, nat = aws_security_group.nat.id }
}
output "l6_runtime_parameter_name" {
  value = var.runtime_parameter_name
}
# Runs after the existing HTTP readiness check. Failure is visible, never hidden as a successful L6.
resource "terraform_data" "l6_ready" {
  count            = var.enable_cloudwatch_monitoring && var.enable_legacy_app && !var.enable_asg ? 1 : 0
  triggers_replace = [aws_instance.app[0].id, sha256(local.l6_agent_config), filesha256("${path.module}/scripts/l6-wait-logs.ps1")]
  depends_on       = [terraform_data.demo_ready, aws_cloudwatch_log_group.l6]
  provisioner "local-exec" {
    interpreter = ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command"]
    command     = "& '${abspath(path.module)}/scripts/l6-wait-logs.ps1' -Region '${var.region}' -InstanceId '${aws_instance.app[0].id}' -GroupPrefix '/${var.project_prefix}/l6'"
  }
}

output "l6_http_cidrs" {
  value = setunion(toset([local.demo_cidr]), var.demo_extra_cidrs)
}
output "l6_app_subnet_cidrs" {
  value = aws_subnet.app[*].cidr_block
}
output "l6_outbound_ports" {
  value = [for p in local.outbound_ports : tonumber(p)]
}
output "l6_optional_security_groups" {
  value = { redis = try(aws_security_group.elasticache[0].id, null), ssm = try(aws_security_group.ssm_endpoints[0].id, null) }
}
