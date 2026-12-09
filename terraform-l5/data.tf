resource "aws_db_subnet_group" "private" {
  name       = "${var.project_prefix}-db"
  subnet_ids = aws_subnet.data[*].id
  tags       = { Name = "${var.project_prefix}-private-db" }
}
resource "aws_db_instance" "mysql" {
  identifier                = "${var.project_prefix}-mysql"
  engine                    = "mysql"
  instance_class            = var.db_instance_class
  allocated_storage         = 20
  storage_type              = "gp3"
  db_name                   = "smartcafe_db"
  username                  = var.db_username
  password                  = var.db_password
  port                      = 3306
  db_subnet_group_name      = aws_db_subnet_group.private.name
  vpc_security_group_ids    = [aws_security_group.db.id]
  publicly_accessible       = false
  multi_az                  = var.rds_multi_az
  backup_retention_period   = var.backup_retention_days
  backup_window             = "02:00-03:00"
  maintenance_window        = "sun:04:00-sun:05:00"
  storage_encrypted         = true
  deletion_protection       = var.rds_deletion_protection
  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.project_prefix}-final-${random_id.bucket.hex}"
  apply_immediately         = false
  tags                      = { Name = "${var.project_prefix}-mysql-private" }
}
resource "random_id" "bucket" {
  byte_length = 4
}

resource "aws_s3_bucket_public_access_block" "photos" {
  bucket                  = var.s3_photos_bucket
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_versioning" "photos" {
  bucket = var.s3_photos_bucket
  versioning_configuration {
    status = "Enabled"
  }
}
resource "aws_s3_bucket_server_side_encryption_configuration" "photos" {
  bucket = var.s3_photos_bucket
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "deploy" {
  bucket                  = var.s3_deploy_bucket
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_object" "app" {
  bucket = var.s3_deploy_bucket
  key    = "releases/${filemd5("${path.module}/${var.application_zip_path}")}/smartcafe-app.zip"
  lifecycle { create_before_destroy = true }
  source = "${path.module}/${var.application_zip_path}"
  etag   = filemd5("${path.module}/${var.application_zip_path}")
}
