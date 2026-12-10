
resource "aws_db_subnet_group" "private" {
  name       = "${var.project_prefix}-db"
  subnet_ids = aws_subnet.data[*].id
  tags       = { Name = "${var.project_prefix}-private-db" }
}

resource "aws_db_instance" "mysql" {
  identifier              = "${var.project_prefix}-mysql"
  snapshot_identifier     = data.aws_db_snapshot.demo_latest.id
  instance_class          = var.db_instance_class
  port                    = 3306
  db_subnet_group_name    = aws_db_subnet_group.private.name
  vpc_security_group_ids  = [aws_security_group.db.id]
  publicly_accessible     = false
  storage_encrypted       = true
  multi_az                = var.rds_multi_az
  max_allocated_storage   = var.rds_max_allocated_storage
  backup_retention_period = var.backup_retention_days
  backup_window           = "02:00-03:00"
  maintenance_window      = "sun:04:00-sun:05:00"

  deletion_protection       = var.rds_deletion_protection
  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.project_prefix}-final-${random_id.bucket.hex}"
  apply_immediately         = false

  tags = { Name = "${var.project_prefix}-mysql-private" }

  lifecycle {
    ignore_changes = [snapshot_identifier]

    precondition {
      condition     = data.aws_db_snapshot.demo_latest.status == "available"
      error_message = "Latest RDS snapshot must be available."
    }
  }
}

resource "random_id" "bucket" {
  byte_length = 4
}

resource "aws_s3_object" "app" {
  bucket = var.s3_deploy_bucket
  key    = "releases/${filemd5("${path.module}/${var.application_zip_path}")}/smartcafe-app.zip"

  lifecycle {
    create_before_destroy = true
  }

  source = "${path.module}/${var.application_zip_path}"
  etag   = filemd5("${path.module}/${var.application_zip_path}")
}
