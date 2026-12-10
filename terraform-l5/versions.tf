terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 5.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
    http   = { source = "hashicorp/http", version = "~> 3.6" }
  }
}
provider "aws" {
  region = var.region
  default_tags {
    tags = { Project = "SmartCafe", Stage = "L5", ManagedBy = "Terraform" }
  }
}
