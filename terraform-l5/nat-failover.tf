locals {
  failover_enabled = local.nat_mode == "dual_instance_ha" && var.enable_nat_failover
}
data "aws_caller_identity" "failover" {
  count = local.failover_enabled ? 1 : 0
}
resource "aws_iam_role" "nat_failover" {
  count              = local.failover_enabled && var.nat_failover_role_arn == null ? 1 : 0
  name               = "${var.project_prefix}-nat-failover"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }, Action = "sts:AssumeRole" }] })
}
resource "aws_cloudwatch_log_group" "nat_failover" {
  count             = local.failover_enabled ? 1 : 0
  name              = "/aws/lambda/${var.project_prefix}-nat-failover"
  retention_in_days = var.l6_log_retention_days
}
resource "aws_iam_role_policy" "nat_failover" {
  count = local.failover_enabled && var.nat_failover_role_arn == null ? 1 : 0
  role  = aws_iam_role.nat_failover[0].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = ["ec2:DescribeInstances", "ec2:DescribeInstanceStatus", "ec2:DescribeRouteTables", "cloudwatch:DescribeAlarms", "ssm:GetCommandInvocation"], Resource = "*" },
    { Effect = "Allow", Action = "ec2:ReplaceRoute", Resource = [for r in aws_route_table.app_dual : "arn:aws:ec2:${var.region}:${data.aws_caller_identity.failover[0].account_id}:route-table/${r.id}"] },
    { Effect = "Allow", Action = "ssm:SendCommand", Resource = "arn:aws:ssm:${var.region}::document/AWS-RunShellScript" },
    { Effect = "Allow", Action = "ssm:SendCommand", Resource = "arn:aws:ec2:${var.region}:${data.aws_caller_identity.failover[0].account_id}:instance/*", Condition = { StringEquals = { "ssm:resourceTag/Role" = "smartcafe-app", "ssm:resourceTag/SmartCafeDeployment" = var.project_prefix } } },
    { Effect = "Allow", Action = "sns:Publish", Resource = local.alert_topic_arn },
    { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.nat_failover[0].arn}:*" }
  ] })
}
resource "aws_lambda_function" "nat_failover" {
  count                          = local.failover_enabled ? 1 : 0
  function_name                  = "${var.project_prefix}-nat-failover"
  role                           = var.nat_failover_role_arn != null ? var.nat_failover_role_arn : aws_iam_role.nat_failover[0].arn
  runtime                        = "python3.12"
  handler                        = "nat_failover.handler"
  filename                       = "${path.module}/app_artifacts/nat-failover.zip"
  source_code_hash               = filebase64sha256("${path.module}/app_artifacts/nat-failover.zip")
  timeout                        = 120
  reserved_concurrent_executions = 1
  environment {
    variables = { FAILOVER_CONFIG = jsonencode({ topic = local.alert_topic_arn, nats = [for i in range(2) : { id = aws_instance.nat[i].id, eni = aws_instance.nat[i].primary_network_interface_id, ip = aws_instance.nat[i].public_ip, alarm = aws_cloudwatch_metric_alarm.nat_status[i].alarm_name }], routes = [for i in range(2) : { id = aws_route_table.app_dual[i].id, subnet = aws_subnet.app[i].id }] }) }
  }
  depends_on = [aws_iam_role_policy.nat_failover, aws_cloudwatch_log_group.nat_failover, aws_route.dual_automatic]
}
resource "aws_cloudwatch_event_rule" "nat_failover" {
  count         = local.failover_enabled ? 1 : 0
  name          = "${var.project_prefix}-nat-failover"
  event_pattern = jsonencode({ source = ["aws.cloudwatch"], detail-type = ["CloudWatch Alarm State Change"], detail = { alarmName = aws_cloudwatch_metric_alarm.nat_status[*].alarm_name, state = { value = ["ALARM"] } } })
}
resource "aws_cloudwatch_event_target" "nat_failover" {
  count = local.failover_enabled ? 1 : 0
  rule  = aws_cloudwatch_event_rule.nat_failover[0].name
  arn   = aws_lambda_function.nat_failover[0].arn
}
resource "aws_lambda_permission" "nat_failover" {
  count         = local.failover_enabled ? 1 : 0
  statement_id  = "AllowEventBridge"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.nat_failover[0].function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.nat_failover[0].arn
}
resource "aws_cloudwatch_metric_alarm" "failover_errors" {
  count               = local.failover_enabled ? 1 : 0
  alarm_name          = "${var.project_prefix}-nat-failover-errors"
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  dimensions          = { FunctionName = aws_lambda_function.nat_failover[0].function_name }
  statistic           = "Sum"
  period              = 60
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alert_actions
  ok_actions          = local.alert_actions
}
