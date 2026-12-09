variable "region" {
  type    = string
  default = "us-east-1"
  validation {
    condition     = var.region == "us-east-1"
    error_message = "Le projet exige us-east-1."
  }
}
variable "project_prefix" {
  type    = string
  default = "smartcafe-l5"
}
variable "allowed_demo_cidr" {
  type        = string
  description = "IPv4 CIDR allowed to use ALB; /32 recommended for private demonstration."
  validation {
    condition     = can(cidrnetmask(var.allowed_demo_cidr))
    error_message = "Un CIDR IPv4 valide est requis."
  }
}
variable "enable_ssh_recovery" {
  type        = bool
  default     = true
  description = "Set false after verifying Session Manager access to both EC2 instances."
}
variable "ssh_recovery_cidr" {
  type        = string
  default     = null
  description = "Optional administrator IPv4 /32, independent of ALB clients."
  validation {
    condition     = var.ssh_recovery_cidr == null ? true : (can(cidrnetmask(var.ssh_recovery_cidr)) && can(regex("/32$", var.ssh_recovery_cidr)))
    error_message = "Utilisez une IPv4 /32 pour SSH ou null."
  }
}
variable "smtp_egress_port" {
  type        = number
  default     = 587
  description = "Must match SMTP_PORT in the SSM runtime parameter: STARTTLS 587 or TLS 465."
  validation {
    condition     = contains([465, 587], var.smtp_egress_port)
    error_message = "Le port SMTP Gmail doit être 465 ou 587."
  }
}
variable "enable_bootstrap_http" {
  type        = bool
  default     = true
  description = "Keep HTTP egress during OS dependency installation; disable after verifying repositories use HTTPS only."
}
variable "enable_ssm_vpc_endpoints" {
  type        = bool
  default     = false
  description = "Optional SSM interface endpoints. Leave false while NAT instance provides outbound 443. Extra hourly cost if enabled."
}
variable "enable_secure_elasticache" {
  type        = bool
  default     = false
  description = "Optional private Redis with TLS and AUTH. Separate billable resource from the legacy cluster."
}
variable "enable_elasticache" {
  type        = bool
  default     = false
  description = "Optional Amazon ElastiCache Redis cluster in private subnets. Extra hourly cost if enabled."
}
variable "ssh_key_name" {
  type        = string
  description = "Existing EC2 Key Pair name for debugging; no private key in Terraform"
}
variable "db_username" {
  type    = string
  default = "smartcafe_user"
}
variable "db_password" {
  type        = string
  sensitive   = true
  description = "MySQL password. CAUTION: Terraform state contains secrets. Lab only."
  validation {
    condition     = can(regex("^[A-Za-z0-9]{16,64}$", var.db_password))
    error_message = "For classroom cloud-init use 16-64 alphanumeric chars"
  }
}
# Retained for compatibility with existing tfvars; not read by the bootstrap.
variable "jwt_secret" {
  type        = string
  sensitive   = true
  default     = null
  description = "Deprecated: store JWT_SECRET in the external SSM runtime parameter instead."
}
variable "instance_profile_name" {
  type        = string
  default     = "LabInstanceProfile"
  description = "AWS Academy existing instance profile; do not create IAM roles"
}
variable "app_instance_type" {
  type    = string
  default = "t3.small"
}
variable "nat_instance_type" {
  type    = string
  default = "t3.micro"
}
variable "db_instance_class" {
  type    = string
  default = "db.t3.micro"
}
variable "backup_retention_days" {
  type    = number
  default = 1
  validation {
    condition     = var.backup_retention_days >= 1 && var.backup_retention_days <= 7
    error_message = "Lab: keep from 1 through 7 days"
  }
}
variable "application_zip_path" {
  type    = string
  default = "app_artifacts/smartcafe-app.zip"
}

variable "enable_asg" {
  type        = bool
  default     = false
  description = "Opt-in after IAM/SSM/Redis and production build validation."
}
variable "enable_legacy_app" {
  type        = bool
  default     = true
  description = "Keep singleton during ASG cutover; disable only after reviewing the replacement plan."
}
variable "app_asg_max_size" {
  type    = number
  default = 3
  validation {
    condition     = var.app_asg_max_size >= 3 && var.app_asg_max_size <= 5 && floor(var.app_asg_max_size) == var.app_asg_max_size
    error_message = "Choose an integer between 3 and 5."
  }
}
variable "acm_certificate_arn" {
  type    = string
  default = ""
}
variable "public_app_url" {
  type        = string
  default     = ""
  description = "HTTPS origin of a domain pointing to the ALB; no trailing slash."
}
variable "runtime_parameter_name" {
  type        = string
  default     = ""
  description = "Name of a pre-existing SSM SecureString containing the runtime JSON, not its value."
}
variable "rds_multi_az" {
  type    = bool
  default = false
}
variable "rds_deletion_protection" {
  type    = bool
  default = true
}
variable "enable_nat_gateway_per_az" {
  type        = bool
  default     = false
  description = "Optional higher-cost resilient egress, one NAT Gateway per app AZ. The original NAT EC2 is retained for explicit rollback."
}
variable "enable_cloudwatch_monitoring" {
  type        = bool
  default     = false
  description = "Optional dashboard and alarms; check AWS Academy permissions and costs."
}
