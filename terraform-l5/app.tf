resource "aws_lb" "public" {
  name               = "smartcafe-l5-alb"
  load_balancer_type = "application"
  internal           = false
  security_groups    = [aws_security_group.alb.id]
  subnets            = aws_subnet.public[*].id
}
resource "aws_lb_target_group" "app" {
  name     = "smartcafe-l5-app-tg"
  port     = 8080
  protocol = "HTTP"
  vpc_id   = aws_vpc.main.id
  health_check {
    path                = "/"
    matcher             = "200-399"
    interval            = 30
    healthy_threshold   = 2
    unhealthy_threshold = 5
  }
}
resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.public.arn
  port              = 80
  protocol          = "HTTP"
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app.arn
  }
}
resource "aws_instance" "app" {
  ami                         = data.aws_ami.al2023.id
  instance_type               = var.app_instance_type
  subnet_id                   = aws_subnet.app[0].id
  associate_public_ip_address = false
  vpc_security_group_ids      = [aws_security_group.app.id]
  iam_instance_profile        = var.instance_profile_name
  key_name                    = var.ssh_key_name
  root_block_device {
    volume_size = 20
    volume_type = "gp3"
    encrypted   = true
  }
  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }
  user_data = templatefile("${path.module}/cloud-init-app.sh.tftpl", {
    deploy_bucket = var.s3_deploy_bucket
    photos_bucket = var.s3_photos_bucket
    aws_region    = var.region
    alb_dns_name  = aws_lb.public.dns_name
    db_host       = aws_db_instance.mysql.address
    db_user       = var.db_username
    db_password   = var.db_password
    jwt_secret    = var.jwt_secret
    redis_url     = var.enable_elasticache ? "redis://${aws_elasticache_cluster.redis[0].cache_nodes[0].address}:6379" : ""
    release_md5   = filemd5("${path.module}/${var.application_zip_path}")
  })
  depends_on                  = [aws_route_table_association.app, aws_route_table_association.public, aws_s3_object.app]
  user_data_replace_on_change = true
  tags                        = { Name = "${var.project_prefix}-app-private" }
}
resource "aws_lb_target_group_attachment" "app" {
  target_group_arn = aws_lb_target_group.app.arn
  target_id        = aws_instance.app.id
  port             = 8080
}
