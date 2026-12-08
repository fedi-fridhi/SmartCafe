data "aws_availability_zones" "available" {
  state = "available"
}
locals {
  az = slice(data.aws_availability_zones.available.names, 0, 2)
}
resource "aws_vpc" "main" {
  cidr_block           = "10.20.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "${var.project_prefix}-vpc" }
}
resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.main.id
}
resource "aws_subnet" "public" {
  count                   = 2
  vpc_id                  = aws_vpc.main.id
  availability_zone       = local.az[count.index]
  cidr_block              = cidrsubnet("10.20.0.0/16", 8, count.index + 1)
  map_public_ip_on_launch = true
  tags                    = { Name = "${var.project_prefix}-public-${count.index + 1}", Tier = "public" }
}
resource "aws_subnet" "app" {
  count                   = 2
  vpc_id                  = aws_vpc.main.id
  availability_zone       = local.az[count.index]
  cidr_block              = cidrsubnet("10.20.0.0/16", 8, count.index + 11)
  map_public_ip_on_launch = false
  tags                    = { Name = "${var.project_prefix}-app-${count.index + 1}", Tier = "private-app" }
}
resource "aws_subnet" "data" {
  count                   = 2
  vpc_id                  = aws_vpc.main.id
  availability_zone       = local.az[count.index]
  cidr_block              = cidrsubnet("10.20.0.0/16", 8, count.index + 21)
  map_public_ip_on_launch = false
  tags                    = { Name = "${var.project_prefix}-db-${count.index + 1}", Tier = "private-data" }
}
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.igw.id
  }
}
resource "aws_route_table_association" "public" {
  count          = 2
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}
resource "aws_route_table" "app" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block           = "0.0.0.0/0"
    network_interface_id = aws_instance.nat.primary_network_interface_id
  }
}
resource "aws_route_table_association" "app" {
  count          = 2
  subnet_id      = aws_subnet.app[count.index].id
  route_table_id = aws_route_table.app.id
}
resource "aws_route_table" "data" {
  vpc_id = aws_vpc.main.id /* local VPC route ONLY
 no IGW or NAT */
}
resource "aws_route_table_association" "data" {
  count          = 2
  subnet_id      = aws_subnet.data[count.index].id
  route_table_id = aws_route_table.data.id
}
resource "aws_security_group" "nat" {
  name_prefix = "${var.project_prefix}-nat-"
  vpc_id      = aws_vpc.main.id
  dynamic "ingress" {
    for_each = var.enable_ssh_recovery ? [1] : []
    content {
      from_port   = 22
      to_port     = 22
      protocol    = "tcp"
      cidr_blocks = [var.allowed_demo_cidr]
    }
  }
  ingress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["10.20.11.0/24", "10.20.12.0/24"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
resource "aws_security_group" "alb" {
  name_prefix = "${var.project_prefix}-alb-"
  vpc_id      = aws_vpc.main.id
  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = [var.allowed_demo_cidr]
  }
  egress {
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = ["10.20.0.0/16"]
  }
}
resource "aws_security_group" "app" {
  name_prefix = "${var.project_prefix}-app-"
  vpc_id      = aws_vpc.main.id
  ingress {
    from_port       = 8080
    to_port         = 8080
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }
  dynamic "ingress" {
    for_each = var.enable_ssh_recovery ? [1] : []
    content {
      from_port   = 22
      to_port     = 22
      protocol    = "tcp"
      cidr_blocks = ["10.20.0.0/16"]
    }
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
resource "aws_security_group" "db" {
  name_prefix = "${var.project_prefix}-db-"
  vpc_id      = aws_vpc.main.id
  ingress {
    from_port       = 3306
    to_port         = 3306
    protocol        = "tcp"
    security_groups = [aws_security_group.app.id]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["10.20.0.0/16"]
  }
}
data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["amazon"]
  filter {
    name   = "name"
    values = ["al2023-ami-*-x86_64"]
  }
  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}
resource "aws_instance" "nat" {
  ami                         = data.aws_ami.al2023.id
  instance_type               = var.nat_instance_type
  subnet_id                   = aws_subnet.public[0].id
  iam_instance_profile        = var.instance_profile_name
  source_dest_check           = false
  vpc_security_group_ids      = [aws_security_group.nat.id]
  key_name                    = var.ssh_key_name
  associate_public_ip_address = true
  user_data                   = <<-EOS
#!/bin/bash
set -euxo pipefail
for i in $(seq 1 12); do
  if command -v iptables >/dev/null || dnf install -y iptables-nft; then break; fi
  sleep 15
done
command -v iptables
cat >/usr/local/sbin/smartcafe-nat.sh <<'SCRIPT'
#!/bin/bash
set -e
sysctl -w net.ipv4.ip_forward=1
IFACE=$(ip -o -4 route show to default | awk '{print $5; exit}')
iptables -t nat -C POSTROUTING -o "$IFACE" -j MASQUERADE 2>/dev/null || iptables -t nat -A POSTROUTING -o "$IFACE" -j MASQUERADE
iptables -C FORWARD -i "$IFACE" -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -A FORWARD -i "$IFACE" -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -C FORWARD -o "$IFACE" -j ACCEPT 2>/dev/null || iptables -A FORWARD -o "$IFACE" -j ACCEPT
SCRIPT
chmod 700 /usr/local/sbin/smartcafe-nat.sh
cat >/etc/sysctl.d/99-smartcafe-nat.conf <<'SYSCTL'
net.ipv4.ip_forward=1
SYSCTL
cat >/etc/systemd/system/smartcafe-nat.service <<'UNIT'
[Unit]
Description=SmartCafe lab NAT firewall rules
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/smartcafe-nat.sh
RemainAfterExit=yes
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now smartcafe-nat.service
systemctl enable --now amazon-ssm-agent
EOS
  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }
  root_block_device {
    volume_type = "gp3"
    volume_size = 8
    encrypted   = true
  }
  depends_on                  = [aws_route_table_association.public]
  user_data_replace_on_change = true
  tags                        = { Name = "${var.project_prefix}-nat" }
}
