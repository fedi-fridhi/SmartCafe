
locals {
  # Only non-secret deployment metadata goes into EC2 user_data.
  app_bootstrap = templatefile("${path.module}/cloud-init-app.sh.tftpl", {
    deploy_bucket = var.s3_deploy_bucket
    photos_bucket = var.s3_photos_bucket
    aws_region    = var.region

    public_app_url         = local.demo_url
    runtime_parameter_name = var.runtime_parameter_name
    db_host                = aws_db_instance.mysql.address
    db_user                = var.db_username
    release_key            = aws_s3_object.app.key
    require_redis          = var.enable_asg ? "true" : "false"
    smtp_egress_port       = tostring(var.smtp_egress_port)
    release_md5            = filemd5("${path.module}/${var.application_zip_path}")
    l6_bootstrap           = local.l6_bootstrap
  })
}

# ==========================================
# Application Load Balancer
# Temporary bootstrap configuration
# ==========================================

resource "aws_lb" "public" {
  name               = "smartcafe-l5-alb"
  load_balancer_type = "application"
  internal           = false
  security_groups    = [aws_security_group.alb.id]
  subnets            = aws_subnet.public[*].id
  idle_timeout       = 120
  depends_on         = [aws_route_table_association.public]

  lifecycle {
    precondition {
      condition     = (var.enable_legacy_app || var.enable_asg) && var.runtime_parameter_name != ""
      error_message = "At least one application mode and SSM runtime are required."
    }
  }
}

# ==========================================
# Target Group
# ==========================================

resource "aws_lb_target_group" "app" {
  name                 = "smartcafe-l5-app-tg"
  port                 = 8080
  protocol             = "HTTP"
  vpc_id               = aws_vpc.main.id
  deregistration_delay = 30

  health_check {
    path                = "/api/healthz"
    matcher             = "200"
    interval            = 30
    healthy_threshold   = 2
    unhealthy_threshold = 5
  }
}

# ==========================================
# HTTP Listener - forward to application
# ==========================================

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.public.arn
  port              = 80
  protocol          = "HTTP"
  default_action {
    type             = var.enable_https ? "redirect" : "forward"
    target_group_arn = var.enable_https ? null : aws_lb_target_group.app.arn
    dynamic "redirect" {
      for_each = var.enable_https ? [1] : []
      content {
        port        = "443"
        protocol    = "HTTPS"
        status_code = "HTTP_301"
      }
    }
  }
}

# ==========================================
# HTTPS Listener
# ==========================================


# ==========================================
# Terraform State Migration
# ==========================================

moved {
  from = aws_instance.app
  to   = aws_instance.app[0]
}

moved {
  from = aws_lb_target_group_attachment.app
  to   = aws_lb_target_group_attachment.app[0]
}

# ==========================================
# Private EC2 Application Instance
# ==========================================

resource "aws_instance" "app" {
  count                       = var.enable_legacy_app ? 1 : 0
  ami                         = data.aws_ami.al2023.id
  instance_type               = var.app_instance_type
  subnet_id                   = aws_subnet.app[0].id
  associate_public_ip_address = false
  vpc_security_group_ids      = [aws_security_group.app.id]
  iam_instance_profile        = var.instance_profile_name
  key_name                    = var.ssh_key_name

  root_block_device {
    volume_size = 30
    volume_type = "gp3"
    encrypted   = true
  }

  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }

  monitoring = var.enable_cloudwatch_monitoring && var.l6_detailed_monitoring
  user_data  = local.app_bootstrap

  depends_on = [
    aws_route_table_association.app,
    aws_route.dual_manual,
    aws_route.dual_automatic,
    aws_vpc_endpoint.s3,
    aws_route_table_association.public,
    aws_s3_object.app,
    aws_vpc_security_group_egress_rule.app_external,
    aws_vpc_security_group_egress_rule.app_mysql,
    aws_vpc_security_group_egress_rule.app_redis,
    aws_vpc_security_group_egress_rule.app_ssm,
    aws_vpc_security_group_ingress_rule.app_alb
  ]

  user_data_replace_on_change = true

  lifecycle {
    precondition {
      condition     = length(base64encode(local.app_bootstrap)) <= 21844
      error_message = "EC2 user_data exceeds safe 16 KiB limit; shorten bootstrap payload."
    }
  }

  tags = {
    Name                = "${var.project_prefix}-app-private"
    Role                = "smartcafe-app"
    SmartCafeDeployment = var.project_prefix
  }
}

# ==========================================
# Target Group Attachment
# ==========================================

resource "aws_lb_target_group_attachment" "app" {
  count            = var.enable_legacy_app ? 1 : 0
  target_group_arn = aws_lb_target_group.app.arn
  target_id        = aws_instance.app[0].id
  port             = 8080
}

# ==========================================
# Launch Template
# ==========================================

resource "aws_launch_template" "app" {
  count                  = var.enable_asg ? 1 : 0
  name_prefix            = "${var.project_prefix}-app-"
  image_id               = data.aws_ami.al2023.id
  instance_type          = var.app_instance_type
  key_name               = var.ssh_key_name
  update_default_version = true

  iam_instance_profile {
    name = var.instance_profile_name
  }

  network_interfaces {
    associate_public_ip_address = false
    security_groups             = [aws_security_group.app.id]
  }

  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }

  block_device_mappings {
    device_name = data.aws_ami.al2023.root_device_name

    ebs {
      volume_size           = 30
      volume_type           = "gp3"
      encrypted             = true
      delete_on_termination = true
    }
  }

  user_data = base64encode(local.app_bootstrap)
  monitoring {
    enabled = var.enable_cloudwatch_monitoring && var.l6_detailed_monitoring
  }

  tag_specifications {
    resource_type = "instance"

    tags = {
      Name                = "${var.project_prefix}-asg-app"
      Role                = "smartcafe-app"
      SmartCafeDeployment = var.project_prefix
    }
  }

  lifecycle {
    create_before_destroy = true
    precondition {
      condition     = length(base64encode(local.app_bootstrap)) <= 21844
      error_message = "EC2 user_data exceeds safe 16 KiB limit."
    }
  }
}

# ==========================================
# Auto Scaling Group
# ==========================================

resource "aws_autoscaling_group" "app" {
  count                     = var.enable_asg ? 1 : 0
  name                      = "${var.project_prefix}-asg"
  vpc_zone_identifier       = aws_subnet.app[*].id
  min_size                  = 2
  desired_capacity          = 2
  max_size                  = var.app_asg_max_size
  default_instance_warmup   = 900
  enabled_metrics           = ["GroupDesiredCapacity", "GroupInServiceInstances", "GroupTotalInstances"]
  metrics_granularity       = "1Minute"
  target_group_arns         = [aws_lb_target_group.app.arn]
  health_check_type         = "ELB"
  health_check_grace_period = 900

  launch_template {
    id      = aws_launch_template.app[0].id
    version = tostring(aws_launch_template.app[0].latest_version)
  }

  instance_refresh {
    strategy = "Rolling"

    preferences {
      min_healthy_percentage = 100
      instance_warmup        = 900
    }
  }

  lifecycle {
    ignore_changes = [desired_capacity]

    precondition {
      condition     = ((var.enable_secure_elasticache && !var.enable_elasticache) || var.external_redis_tls_ready) && var.multi_instance_validation_ack
      error_message = "ASG requires shared TLS Redis in SSM and explicit acknowledgement of multi-instance validation prerequisites."
    }
  }

  depends_on = [
    aws_route_table_association.app,
    aws_route.dual_manual,
    aws_route.dual_automatic,
    aws_vpc_endpoint.s3,
    aws_route_table_association.public,
    aws_s3_object.app,
    aws_lb_listener.http,
    aws_lb_listener.https,
    aws_vpc_security_group_egress_rule.app_external,
    aws_vpc_security_group_egress_rule.app_mysql,
    aws_vpc_security_group_egress_rule.app_redis,
    aws_vpc_security_group_egress_rule.app_ssm,
    aws_vpc_security_group_ingress_rule.app_alb
  ]
}

# ==========================================
# Auto Scaling CPU Policy
# ==========================================

resource "aws_autoscaling_policy" "app_cpu" {
  count                  = var.enable_asg ? 1 : 0
  name                   = "${var.project_prefix}-cpu"
  autoscaling_group_name = aws_autoscaling_group.app[0].name
  policy_type            = "TargetTrackingScaling"

  target_tracking_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ASGAverageCPUUtilization"
    }

    target_value = 60
  }
}
