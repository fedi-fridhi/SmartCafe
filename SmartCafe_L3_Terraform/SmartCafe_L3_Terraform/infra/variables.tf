variable "aws_region" {
  type        = string
  description = "Region imposed by the project specification."
  default     = "us-east-1"
  validation {
    condition     = var.aws_region == "us-east-1"
    error_message = "SmartCafe must deploy in us-east-1."
  }
}

variable "owner_tag" {
  type        = string
  description = "Team owner tag, not a password or account ID."
  default     = "smartcafe-team"
}

variable "vpc_cidr" {
  type    = string
  default = "10.0.0.0/16"
}

variable "allowed_demo_cidr" {
  description = "Your current public IPv4 followed by /32. This is required for inbound HTTP; never use 0.0.0.0/0."
  type        = string
  nullable    = false
  validation {
    condition = can(cidrhost(var.allowed_demo_cidr, 0)) && endswith(var.allowed_demo_cidr, "/32") && var.allowed_demo_cidr != "0.0.0.0/32"
    error_message = "Use a valid personal IPv4 CIDR, for example 198.51.100.25/32."
  }
}

variable "instance_type" {
  type    = string
  default = "t3.micro"
  validation {
    condition     = contains(["t2.micro", "t3.micro"], var.instance_type)
    error_message = "Only t2.micro and t3.micro are accepted by this L3 configuration. Verify Academy permissions."
  }
}
