# No logging of request bodies or private tracking data. AWS service metrics only.
resource "aws_cloudwatch_dashboard" "smartcafe" {
  count          = var.enable_cloudwatch_monitoring ? 1 : 0
  dashboard_name = "${var.project_prefix}-operations"
  dashboard_body = jsonencode({ widgets = [
    { type = "metric", x = 0, y = 0, width = 12, height = 6, properties = { title = "ALB errors & latency", region = var.region, period = 300, stat = "Sum", metrics = [
      ["AWS/ApplicationELB", "HTTPCode_Target_5XX_Count", "LoadBalancer", aws_lb.public.arn_suffix],
    ["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", aws_lb.public.arn_suffix, { stat = "Average", yAxis = "right" }]] } },
    { type = "metric", x = 12, y = 0, width = 12, height = 6, properties = { title = "Healthy targets", region = var.region, period = 60, stat = "Minimum", metrics = [
    ["AWS/ApplicationELB", "HealthyHostCount", "LoadBalancer", aws_lb.public.arn_suffix, "TargetGroup", aws_lb_target_group.app.arn_suffix]] } },
    { type = "metric", x = 0, y = 6, width = 12, height = 6, properties = { title = "RDS CPU & connections", region = var.region, period = 300, stat = "Average", metrics = [
      ["AWS/RDS", "CPUUtilization", "DBInstanceIdentifier", aws_db_instance.mysql.identifier],
    ["AWS/RDS", "DatabaseConnections", "DBInstanceIdentifier", aws_db_instance.mysql.identifier, { yAxis = "right" }]] } },
    { type = "metric", x = 12, y = 6, width = 12, height = 6, properties = { title = "RDS storage", region = var.region, period = 300, stat = "Minimum", metrics = [
    ["AWS/RDS", "FreeStorageSpace", "DBInstanceIdentifier", aws_db_instance.mysql.identifier]] } }
  ] })
}
resource "aws_cloudwatch_metric_alarm" "unhealthy_app" {
  count               = var.enable_cloudwatch_monitoring ? 1 : 0
  alarm_name          = "${var.project_prefix}-no-healthy-targets"
  namespace           = "AWS/ApplicationELB"
  metric_name         = "HealthyHostCount"
  dimensions          = { LoadBalancer = aws_lb.public.arn_suffix, TargetGroup = aws_lb_target_group.app.arn_suffix }
  statistic           = "Minimum"
  period              = 60
  evaluation_periods  = 3
  threshold           = 1
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "breaching"
  alarm_description   = "No healthy application target for three minutes. No SNS target configured."
}
resource "aws_cloudwatch_metric_alarm" "db_storage" {
  count               = var.enable_cloudwatch_monitoring ? 1 : 0
  alarm_name          = "${var.project_prefix}-rds-storage-low"
  namespace           = "AWS/RDS"
  metric_name         = "FreeStorageSpace"
  dimensions          = { DBInstanceIdentifier = aws_db_instance.mysql.identifier }
  statistic           = "Minimum"
  period              = 300
  evaluation_periods  = 2
  threshold           = 2147483648
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "missing"
  alarm_description   = "RDS free space below 2 GiB. No SNS target configured."
}
