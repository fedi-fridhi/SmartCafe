variable "nat_mode" {
  type    = string
  default = "single_instance"
  validation {
    condition     = contains(["single_instance", "dual_instance_ha", "nat_gateway_per_az"], var.nat_mode)
    error_message = "Invalid NAT mode."
  }
}
locals {
  nat_mode              = var.enable_nat_gateway_per_az ? "nat_gateway_per_az" : var.nat_mode
  app_metric_dimensions = var.enable_asg ? tomap({ AutoScalingGroupName = aws_autoscaling_group.app[0].name }) : tomap({ InstanceId = aws_instance.app[0].id })
}
variable "al2023_ami_id" {
  type    = string
  default = "ami-02748d0cda7a952af"
}
variable "enable_nat_failover" {
  type    = bool
  default = false
}
variable "nat_failover_role_arn" {
  type        = string
  default     = null
  description = "Existing dedicated Lambda role, or null to create one (requires IAM permission)."
}
variable "enable_s3_gateway_endpoint" {
  type    = bool
  default = false
}
variable "enable_https" {
  type    = bool
  default = false
}
variable "acm_certificate_arn" {
  type    = string
  default = null
}
variable "public_domain" {
  type    = string
  default = null
  validation {
    condition     = var.public_domain == null ? true : can(regex("^[A-Za-z0-9][A-Za-z0-9.-]+[A-Za-z0-9]$", var.public_domain))
    error_message = "Provide a DNS hostname without protocol, port or path."
  }
}
variable "external_redis_tls_ready" {
  type        = bool
  default     = false
  description = "Operator attests shared rediss endpoint is already reachable and configured in SSM."
}
variable "enable_alerts" {
  type    = bool
  default = false
}
variable "alert_emails" {
  type    = set(string)
  default = []
  validation {
    condition     = alltrue([for email in var.alert_emails : can(regex("^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$", email))])
    error_message = "Provide valid email addresses."
  }
}
variable "existing_alert_topic_arn" {
  type    = string
  default = null
}
variable "alert_insufficient_data" {
  type    = bool
  default = false
}
variable "enable_extended_monitoring" {
  type    = bool
  default = false
}
variable "enable_guest_metrics" {
  type    = bool
  default = false
}
variable "rds_cpu_threshold" {
  type    = number
  default = 80
}
resource "terraform_data" "profile_guard" {
  input = local.nat_mode
  lifecycle {
    precondition {
      condition     = !var.enable_nat_failover || (local.nat_mode == "dual_instance_ha" && var.enable_cloudwatch_monitoring && var.enable_alerts)
      error_message = "Automatic NAT failover requires dual NAT, monitoring and alerts."
    }
    precondition {
      condition     = !var.enable_guest_metrics || var.enable_cloudwatch_monitoring
      error_message = "Guest metrics require CloudWatch monitoring."
    }
    precondition {
      condition     = !var.enable_nat_gateway_per_az || var.nat_mode != "dual_instance_ha"
      error_message = "Legacy NAT gateway flag conflicts with dual_instance_ha."
    }
    precondition {
      condition     = !var.enable_https || (var.public_domain != null && var.acm_certificate_arn != null)
      error_message = "HTTPS requires DNS and ACM certificate."
    }
  }
}

variable "rds_max_allocated_storage" {
  type        = number
  default     = 0
  description = "0 disables storage autoscaling; otherwise must exceed restored snapshot allocation per RDS requirements."
}

variable "multi_instance_validation_ack" {
  type        = bool
  default     = false
  description = "Set true only after local multi-instance business tests and runtime Redis verification."
}

variable "enable_nat_guest_metrics" {
  type        = bool
  default     = false
  description = "Optional custom NAT conntrack and host egress metrics; requires cloudwatch:PutMetricData."
}
