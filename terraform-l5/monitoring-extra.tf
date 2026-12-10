locals {
  extra_base = {
    rds-cpu          = { namespace = "AWS/RDS", metric = "CPUUtilization", dimensions = tomap({ DBInstanceIdentifier = aws_db_instance.mysql.identifier }), statistic = "Average", threshold = var.rds_cpu_threshold, period = 300 }
    app-status       = { namespace = "AWS/EC2", metric = "StatusCheckFailed", dimensions = local.app_metric_dimensions, statistic = "Maximum", threshold = 1, period = 60 }
    unhealthy-target = { namespace = "AWS/ApplicationELB", metric = "UnHealthyHostCount", dimensions = tomap({ LoadBalancer = aws_lb.public.arn_suffix, TargetGroup = aws_lb_target_group.app.arn_suffix }), statistic = "Maximum", threshold = 1, period = 60 }
    alb-5xx          = { namespace = "AWS/ApplicationELB", metric = "HTTPCode_ELB_5XX_Count", dimensions = tomap({ LoadBalancer = aws_lb.public.arn_suffix }), statistic = "Sum", threshold = 3, period = 60 }
    rds-memory       = { namespace = "AWS/RDS", metric = "FreeableMemory", dimensions = tomap({ DBInstanceIdentifier = aws_db_instance.mysql.identifier }), statistic = "Minimum", threshold = 134217728, period = 300 }
    target-5xx       = { namespace = "AWS/ApplicationELB", metric = "HTTPCode_Target_5XX_Count", dimensions = tomap({ LoadBalancer = aws_lb.public.arn_suffix }), statistic = "Sum", threshold = 3, period = 60 }
    alb-latency      = { namespace = "AWS/ApplicationELB", metric = "TargetResponseTime", dimensions = tomap({ LoadBalancer = aws_lb.public.arn_suffix }), statistic = "Average", threshold = 2, period = 60 }
  }
  extra_asg = var.enable_asg ? {
    # Alarm when fewer than 2 targets are healthy, even if the app is still available.
    redundancy    = { namespace = "AWS/ApplicationELB", metric = "HealthyHostCount", dimensions = tomap({ LoadBalancer = aws_lb.public.arn_suffix, TargetGroup = aws_lb_target_group.app.arn_suffix }), statistic = "Minimum", threshold = 2, period = 60 }
    asg-inservice = { namespace = "AWS/AutoScaling", metric = "GroupInServiceInstances", dimensions = tomap({ AutoScalingGroupName = aws_autoscaling_group.app[0].name }), statistic = "Minimum", threshold = 2, period = 60 }
  } : {}
  extra_guest = var.enable_guest_metrics ? {
    app-memory = { namespace = "SmartCafe/${var.project_prefix}/Host", metric = "mem_used_percent", dimensions = local.app_metric_dimensions, statistic = "Maximum", threshold = 85, period = 60 }
    app-disk   = { namespace = "SmartCafe/${var.project_prefix}/Host", metric = "disk_used_percent", dimensions = local.app_metric_dimensions, statistic = "Maximum", threshold = 85, period = 60 }
  } : {}
  extra_nat_guest = var.enable_nat_guest_metrics && local.nat_mode != "nat_gateway_per_az" ? merge({
    for i in range(local.nat_mode == "dual_instance_ha" ? 2 : 1) : "nat-${i + 1}-conntrack" => { namespace = "SmartCafe/${var.project_prefix}/NAT", metric = "ConntrackPercent", dimensions = tomap({ InstanceId = aws_instance.nat[i].id }), statistic = "Maximum", threshold = 80, period = 60 }
    }, {
    for i in range(local.nat_mode == "dual_instance_ha" ? 2 : 1) : "nat-${i + 1}-host-egress" => { namespace = "SmartCafe/${var.project_prefix}/NAT", metric = "NatHostEgressOk", dimensions = tomap({ InstanceId = aws_instance.nat[i].id }), statistic = "Minimum", threshold = 1, period = 60 }
  }) : {}
  extra_nat = local.nat_mode == "nat_gateway_per_az" ? merge({
    for i in range(2) : "nat-gw-${i + 1}-port-errors" => { namespace = "AWS/NATGateway", metric = "ErrorPortAllocation", dimensions = tomap({ NatGatewayId = aws_nat_gateway.az[i].id }), statistic = "Sum", threshold = 1, period = 60 }
    }, {
    for i in range(2) : "nat-gw-${i + 1}-drops" => { namespace = "AWS/NATGateway", metric = "PacketsDropCount", dimensions = tomap({ NatGatewayId = aws_nat_gateway.az[i].id }), statistic = "Sum", threshold = 10, period = 60 }
    }) : {
    for i in range(local.nat_mode == "dual_instance_ha" ? 2 : 1) : "nat-${i + 1}-cpu" => { namespace = "AWS/EC2", metric = "CPUUtilization", dimensions = tomap({ InstanceId = aws_instance.nat[i].id }), statistic = "Average", threshold = 80, period = 300 }
  }
}
resource "aws_cloudwatch_metric_alarm" "extra" {
  for_each                  = var.enable_cloudwatch_monitoring && var.enable_extended_monitoring ? merge(local.extra_base, local.extra_asg, local.extra_guest, local.extra_nat, local.extra_nat_guest) : {}
  alarm_name                = "${var.project_prefix}-${each.key}"
  namespace                 = each.value.namespace
  metric_name               = each.value.metric
  dimensions                = each.value.dimensions
  statistic                 = each.value.statistic
  threshold                 = each.value.threshold
  period                    = each.value.period
  evaluation_periods        = 2
  datapoints_to_alarm       = 2
  comparison_operator       = (contains(["redundancy", "asg-inservice", "rds-memory"], each.key) || endswith(each.key, "-host-egress")) ? "LessThanThreshold" : "GreaterThanOrEqualToThreshold"
  treat_missing_data        = "missing"
  alarm_actions             = local.alert_actions
  ok_actions                = local.alert_actions
  insufficient_data_actions = var.alert_insufficient_data ? local.alert_actions : []
}
resource "aws_cloudwatch_metric_alarm" "nat_status" {
  count               = var.enable_cloudwatch_monitoring && (var.enable_extended_monitoring || var.enable_nat_failover) && local.nat_mode != "nat_gateway_per_az" ? (local.nat_mode == "dual_instance_ha" ? 2 : 1) : 0
  alarm_name          = "${var.project_prefix}-nat-${count.index + 1}-status"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed"
  dimensions          = { InstanceId = aws_instance.nat[count.index].id }
  statistic           = "Maximum"
  threshold           = 1
  period              = 60
  evaluation_periods  = 2
  datapoints_to_alarm = 2
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "breaching"
  alarm_actions       = local.alert_actions
  ok_actions          = local.alert_actions
}
