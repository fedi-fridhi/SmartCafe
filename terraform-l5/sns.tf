resource "aws_sns_topic" "alerts" {
  count = var.enable_alerts && var.existing_alert_topic_arn == null ? 1 : 0
  name  = "${var.project_prefix}-alerts"
}
locals {
  alert_topic_arn = var.enable_alerts ? (var.existing_alert_topic_arn != null ? var.existing_alert_topic_arn : aws_sns_topic.alerts[0].arn) : null
  alert_actions   = var.enable_alerts ? [local.alert_topic_arn] : []
}
data "aws_caller_identity" "alerts" {
  count = var.enable_alerts && var.existing_alert_topic_arn == null ? 1 : 0
}
resource "aws_sns_topic_policy" "alerts" {
  count = var.enable_alerts && var.existing_alert_topic_arn == null ? 1 : 0
  arn   = aws_sns_topic.alerts[0].arn
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Sid = "Owner", Effect = "Allow", Principal = { AWS = "arn:aws:iam::${data.aws_caller_identity.alerts[0].account_id}:root" }, Action = "sns:*", Resource = aws_sns_topic.alerts[0].arn },
      { Sid = "CloudWatch", Effect = "Allow", Principal = { Service = "cloudwatch.amazonaws.com" }, Action = "sns:Publish", Resource = aws_sns_topic.alerts[0].arn, Condition = { StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.alerts[0].account_id }, ArnLike = { "aws:SourceArn" = "arn:aws:cloudwatch:${var.region}:${data.aws_caller_identity.alerts[0].account_id}:alarm:${var.project_prefix}-*" } } }
    ]
  })
}
resource "aws_sns_topic_subscription" "email" {
  for_each   = var.enable_alerts ? var.alert_emails : toset([])
  topic_arn  = local.alert_topic_arn
  protocol   = "email"
  endpoint   = each.value
  depends_on = [aws_sns_topic_policy.alerts]
}
output "alert_topic_arn" {
  value = local.alert_topic_arn
}
