variable "s3_photos_bucket" {
  type        = string
  description = "Existing private S3 bucket managed outside Terraform"
}
variable "s3_deploy_bucket" {
  type        = string
  description = "Existing private S3 bucket managed outside Terraform"
}
