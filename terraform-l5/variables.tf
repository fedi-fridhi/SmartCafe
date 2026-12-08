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
  description = "Public IPv4 of presenter with /32; restrict HTTP and SSH"
}
variable "enable_ssh_recovery" {
  type        = bool
  default     = true
  description = "Set false after verifying Session Manager access to both EC2 instances."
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
variable "jwt_secret" {
  type        = string
  sensitive   = true
  description = "Random JWT secret, do not commit. Lab only."
  validation {
    condition     = can(regex("^[A-Za-z0-9_-]{32,128}$", var.jwt_secret))
    error_message = "JWT secret: 32-128 characters [A-Za-z0-9_-], pour securiser le fichier .env genere."
  }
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
