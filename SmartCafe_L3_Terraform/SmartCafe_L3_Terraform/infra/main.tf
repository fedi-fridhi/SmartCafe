data "aws_availability_zones" "available" {
  state = "available"
  filter {
    name   = "opt-in-status"
    values = ["opt-in-not-required"]
  }
}

locals {
  azs = slice(data.aws_availability_zones.available.names, 0, 2)
  public_cidrs  = ["10.0.1.0/24", "10.0.2.0/24"]
  private_cidrs = ["10.0.11.0/24", "10.0.12.0/24"]
}

resource "aws_vpc" "smartcafe" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags = { Name = "smartcafe-l3-vpc" }
}

resource "aws_internet_gateway" "public" {
  vpc_id = aws_vpc.smartcafe.id
  tags   = { Name = "smartcafe-l3-igw" }
}

resource "aws_subnet" "public" {
  count                   = 2
  vpc_id                  = aws_vpc.smartcafe.id
  cidr_block              = local.public_cidrs[count.index]
  availability_zone       = local.azs[count.index]
  map_public_ip_on_launch = false
  tags = { Name = "smartcafe-l3-public-${count.index + 1}" , Tier = "public" }
}

resource "aws_subnet" "private" {
  count                   = 2
  vpc_id                  = aws_vpc.smartcafe.id
  cidr_block              = local.private_cidrs[count.index]
  availability_zone       = local.azs[count.index]
  map_public_ip_on_launch = false
  tags = { Name = "smartcafe-l3-private-${count.index + 1}", Tier = "private" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.smartcafe.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.public.id
  }
  tags = { Name = "smartcafe-l3-public-rt" }
}

resource "aws_route_table_association" "public" {
  count          = 2
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table" "private" {
  vpc_id = aws_vpc.smartcafe.id
  # Intentional: only the VPC local route, no NAT Gateway, no direct outbound route.
  tags   = { Name = "smartcafe-l3-private-rt" }
}

resource "aws_route_table_association" "private" {
  count          = 2
  subnet_id      = aws_subnet.private[count.index].id
  route_table_id = aws_route_table.private.id
}

resource "aws_security_group" "demo" {
  name_prefix = "smartcafe-l3-demo-"
  description = "L3 demo: HTTP from a single specified IPv4, no SSH."
  vpc_id      = aws_vpc.smartcafe.id
  tags        = { Name = "smartcafe-l3-demo-sg" }
}

resource "aws_vpc_security_group_ingress_rule" "http_demo" {
  security_group_id = aws_security_group.demo.id
  description       = "Demo access restricted to team public IP"
  cidr_ipv4         = var.allowed_demo_cidr
  from_port         = 80
  to_port           = 80
  ip_protocol       = "tcp"
}

resource "aws_vpc_security_group_egress_rule" "out_https" {
  security_group_id = aws_security_group.demo.id
  description       = "Outbound HTTPS for demo subnet"
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
}

resource "aws_vpc_security_group_egress_rule" "out_http" {
  security_group_id = aws_security_group.demo.id
  description       = "Outbound HTTP for demo subnet"
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = 80
  to_port           = 80
  ip_protocol       = "tcp"
}

# Future app instance group will reuse the private subnets but NOT this public-demo SG.
resource "aws_security_group" "future_private_app" {
  name_prefix = "smartcafe-l3-app-private-"
  description = "Placeholder app security group: no public ingress and no broad egress."
  vpc_id      = aws_vpc.smartcafe.id
  tags        = { Name = "smartcafe-l3-private-app-sg" }
}

data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["137112412989"] # Amazon
  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-x86_64"]
  }
  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

resource "aws_instance" "demo" {
  ami                         = data.aws_ami.al2023.id
  instance_type               = var.instance_type
  subnet_id                   = aws_subnet.public[0].id
  associate_public_ip_address = true
  vpc_security_group_ids      = [aws_security_group.demo.id]
  user_data                   = file("${path.module}/user-data.sh")
  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }
  root_block_device {
    volume_type           = "gp3"
    volume_size           = 8
    encrypted             = true
    delete_on_termination = true
  }
  tags = { Name = "smartcafe-l3-demo-ec2" }
}
