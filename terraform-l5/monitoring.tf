# Existing alarm addresses preserved; optional SNS notifications.
resource "aws_cloudwatch_metric_alarm" "unhealthy_app" {
  count                     = var.enable_cloudwatch_monitoring ? 1 : 0
  alarm_name                = "${var.project_prefix}-no-healthy-targets"
  namespace                 = "AWS/ApplicationELB"
  metric_name               = "HealthyHostCount"
  dimensions                = { LoadBalancer = aws_lb.public.arn_suffix, TargetGroup = aws_lb_target_group.app.arn_suffix }
  statistic                 = "Minimum"
  period                    = 60
  evaluation_periods        = 2
  datapoints_to_alarm       = 2
  threshold                 = 1
  comparison_operator       = "LessThanThreshold"
  treat_missing_data        = "missing"
  alarm_actions             = local.alert_actions
  ok_actions                = local.alert_actions
  insufficient_data_actions = var.alert_insufficient_data ? local.alert_actions : []
  alarm_description         = "Two measured minutes with zero healthy targets. Missing data is not proof of failure."
}
resource "aws_cloudwatch_metric_alarm" "ec2_cpu" {
  count                     = var.enable_cloudwatch_monitoring ? 1 : 0
  alarm_name                = "${var.project_prefix}-ec2-high-cpu"
  namespace                 = "AWS/EC2"
  metric_name               = "CPUUtilization"
  dimensions                = local.app_metric_dimensions
  statistic                 = "Average"
  period                    = var.l6_detailed_monitoring ? 60 : 300
  evaluation_periods        = 2
  datapoints_to_alarm       = 2
  threshold                 = 60
  comparison_operator       = "GreaterThanOrEqualToThreshold"
  treat_missing_data        = "missing"
  alarm_actions             = local.alert_actions
  ok_actions                = local.alert_actions
  insufficient_data_actions = var.alert_insufficient_data ? local.alert_actions : []
  alarm_description         = "Measured CPU >= 60% for two periods."
}
# Real HTTP status counts are an alternative second demo alarm if EC2 detailed monitoring is denied.
# Metric filter also validates the centralized log pipeline. Only 5xx from the actual Nginx access log.
resource "aws_cloudwatch_log_metric_filter" "http_5xx" {
  count          = var.enable_cloudwatch_monitoring ? 1 : 0
  name           = "${var.project_prefix}-http-5xx"
  log_group_name = aws_cloudwatch_log_group.l6["nginx/access"].name
  pattern        = "{ $.status >= 500 && $.status <= 599 }"
  metric_transformation {
    name          = "Http5xx"
    namespace     = "SmartCafe/${var.project_prefix}/L6"
    value         = "1"
    default_value = "0"
  }
}
resource "aws_cloudwatch_metric_alarm" "http_5xx" {
  count                     = var.enable_cloudwatch_monitoring ? 1 : 0
  alarm_name                = "${var.project_prefix}-http-5xx"
  namespace                 = "SmartCafe/${var.project_prefix}/L6"
  metric_name               = "Http5xx"
  statistic                 = "Sum"
  period                    = 60
  evaluation_periods        = 1
  threshold                 = 3
  comparison_operator       = "GreaterThanOrEqualToThreshold"
  treat_missing_data        = "notBreaching"
  alarm_actions             = local.alert_actions
  ok_actions                = local.alert_actions
  insufficient_data_actions = var.alert_insufficient_data ? local.alert_actions : []
  alarm_description         = "Three real 5xx Nginx responses within a minute. Missing is idle/no data, not a health guarantee."
  depends_on                = [aws_cloudwatch_log_metric_filter.http_5xx]
}
resource "aws_cloudwatch_metric_alarm" "db_storage" {
  count                     = var.enable_cloudwatch_monitoring ? 1 : 0
  alarm_name                = "${var.project_prefix}-rds-storage-low"
  namespace                 = "AWS/RDS"
  metric_name               = "FreeStorageSpace"
  dimensions                = { DBInstanceIdentifier = aws_db_instance.mysql.identifier }
  statistic                 = "Minimum"
  period                    = 300
  evaluation_periods        = 2
  threshold                 = 2147483648
  comparison_operator       = "LessThanThreshold"
  treat_missing_data        = "missing"
  alarm_actions             = local.alert_actions
  ok_actions                = local.alert_actions
  insufficient_data_actions = var.alert_insufficient_data ? local.alert_actions : []
  alarm_description         = "RDS free space below 2 GiB. Never fill RDS for demo."
}
variable "l6_detailed_monitoring" {
  type        = bool
  default     = true
  description = "EC2 1-minute monitoring. Disable if denied by Learner Lab; HTTP 5xx alarm remains available."
}
locals {
  l6_alarm_names = concat(
    aws_cloudwatch_metric_alarm.unhealthy_app[*].alarm_name,
    aws_cloudwatch_metric_alarm.ec2_cpu[*].alarm_name,
    aws_cloudwatch_metric_alarm.http_5xx[*].alarm_name,
    aws_cloudwatch_metric_alarm.db_storage[*].alarm_name,
    [for a in aws_cloudwatch_metric_alarm.extra : a.alarm_name],
    aws_cloudwatch_metric_alarm.nat_status[*].alarm_name,
    aws_cloudwatch_metric_alarm.failover_errors[*].alarm_name
  )
  l6_alarm_arns = concat(
    aws_cloudwatch_metric_alarm.unhealthy_app[*].arn,
    aws_cloudwatch_metric_alarm.ec2_cpu[*].arn,
    aws_cloudwatch_metric_alarm.http_5xx[*].arn,
    aws_cloudwatch_metric_alarm.db_storage[*].arn,
    [for a in aws_cloudwatch_metric_alarm.extra : a.arn],
    aws_cloudwatch_metric_alarm.nat_status[*].arn,
    aws_cloudwatch_metric_alarm.failover_errors[*].arn
  )
}
resource "aws_cloudwatch_dashboard" "smartcafe" {
  count          = var.enable_cloudwatch_monitoring ? 1 : 0
  dashboard_name = "SmartCafe-L6-Operations"
  dashboard_body = jsonencode({ widgets = concat([
    { type = "alarm", x = 0, y = 0, width = 24, height = 4, properties = { title = "L6 alarm status", alarms = local.l6_alarm_arns } },
    { type = "metric", x = 0, y = 4, width = 12, height = 6, properties = { title = "Healthy / unhealthy targets", region = var.region, period = 60, stat = "Minimum", metrics = [
      ["AWS/ApplicationELB", "HealthyHostCount", "LoadBalancer", aws_lb.public.arn_suffix, "TargetGroup", aws_lb_target_group.app.arn_suffix],
      ["AWS/ApplicationELB", "UnHealthyHostCount", "LoadBalancer", aws_lb.public.arn_suffix, "TargetGroup", aws_lb_target_group.app.arn_suffix, { stat = "Maximum" }]
    ] } },
    { type = "metric", x = 12, y = 4, width = 12, height = 6, properties = { title = "HTTP requests / errors", region = var.region, period = 60, stat = "Sum", metrics = [
      ["AWS/ApplicationELB", "RequestCount", "LoadBalancer", aws_lb.public.arn_suffix],
      ["AWS/ApplicationELB", "HTTPCode_ELB_4XX_Count", "LoadBalancer", aws_lb.public.arn_suffix],
      ["AWS/ApplicationELB", "HTTPCode_ELB_5XX_Count", "LoadBalancer", aws_lb.public.arn_suffix],
      ["AWS/ApplicationELB", "HTTPCode_Target_4XX_Count", "LoadBalancer", aws_lb.public.arn_suffix],
      ["AWS/ApplicationELB", "HTTPCode_Target_5XX_Count", "LoadBalancer", aws_lb.public.arn_suffix]
    ] } },
    { type = "metric", x = 0, y = 10, width = 12, height = 6, properties = { title = "Latency / Nginx 5xx", region = var.region, period = 60, stat = "Average", metrics = [
      ["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", aws_lb.public.arn_suffix],
      ["SmartCafe/${var.project_prefix}/L6", "Http5xx", { stat = "Sum", yAxis = "right" }]
    ] } },
    { type = "metric", x = 12, y = 10, width = 12, height = 6, properties = { title = "Application CPU", region = var.region, period = var.l6_detailed_monitoring ? 60 : 300, stat = "Average", metrics = [
      ["AWS/EC2", "CPUUtilization", var.enable_asg ? "AutoScalingGroupName" : "InstanceId", var.enable_asg ? aws_autoscaling_group.app[0].name : aws_instance.app[0].id]
    ] } },
    { type = "metric", x = 0, y = 16, width = 12, height = 6, properties = { title = "RDS CPU / connections", region = var.region, period = 60, stat = "Average", metrics = [
      ["AWS/RDS", "CPUUtilization", "DBInstanceIdentifier", aws_db_instance.mysql.identifier],
      ["AWS/RDS", "DatabaseConnections", "DBInstanceIdentifier", aws_db_instance.mysql.identifier, { yAxis = "right" }]
    ] } },
    { type = "metric", x = 12, y = 16, width = 12, height = 6, properties = { title = "RDS free storage (bytes)", region = var.region, period = 60, stat = "Minimum", metrics = [
      ["AWS/RDS", "FreeStorageSpace", "DBInstanceIdentifier", aws_db_instance.mysql.identifier]
    ] } },
    { type = "log", x = 0, y = 22, width = 12, height = 7, properties = { title = "Recent application events", region = var.region, view = "table", query = "SOURCE '${aws_cloudwatch_log_group.l6["backend"].name}' | SOURCE '${aws_cloudwatch_log_group.l6["frontend"].name}' | fields @timestamp, source, priority, event | sort @timestamp desc | limit 25" } },
    { type = "log", x = 12, y = 22, width = 12, height = 7, properties = { title = "Recent system / Nginx errors", region = var.region, view = "table", query = "SOURCE '${aws_cloudwatch_log_group.l6["system"].name}' | SOURCE '${aws_cloudwatch_log_group.l6["nginx/error"].name}' | fields @timestamp, source, priority, event | filter priority <= 4 | sort @timestamp desc | limit 25" } },
    { type = "log", x = 0, y = 29, width = 24, height = 6, properties = { title = "HTTP status counts (privacy filtered)", region = var.region, view = "table", query = "SOURCE '${aws_cloudwatch_log_group.l6["nginx/access"].name}' | stats count(*) as requests by status | sort status asc" } }
  ], var.enable_extended_monitoring ? [{ type = "metric", x = 0, y = 35, width = 24, height = 6, properties = { title = "NAT traffic", region = var.region, period = 300, stat = "Sum", metrics = local.nat_mode == "nat_gateway_per_az" ? [for pair in setproduct(aws_nat_gateway.az[*].id, ["BytesInFromSource", "BytesOutToDestination"]) : ["AWS/NATGateway", pair[1], "NatGatewayId", pair[0]]] : [for pair in setproduct(aws_instance.nat[*].id, ["NetworkIn", "NetworkOut"]) : ["AWS/EC2", pair[1], "InstanceId", pair[0]]] } }] : []) })
}
output "l6_alarm_names" {
  value = local.l6_alarm_names
}
output "l6_alarm_app" {
  value = try(aws_cloudwatch_metric_alarm.unhealthy_app[0].alarm_name, null)
}
output "l6_alarm_cpu" {
  value = try(aws_cloudwatch_metric_alarm.ec2_cpu[0].alarm_name, null)
}
output "l6_alarm_http_5xx" {
  value = try(aws_cloudwatch_metric_alarm.http_5xx[0].alarm_name, null)
}
output "l6_dashboard_name" {
  value = try(aws_cloudwatch_dashboard.smartcafe[0].dashboard_name, null)
}
