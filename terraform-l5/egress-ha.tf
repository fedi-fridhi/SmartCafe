# Keep the low-cost original NAT as default. Optional zonal NAT gateways avoid
# using the other AZ for egress. Existing app subnets and data subnets are preserved.
resource "aws_eip" "nat_az" {
  count  = local.nat_mode == "nat_gateway_per_az" ? 2 : 0
  domain = "vpc"
  tags   = { Name = "${var.project_prefix}-nat-eip-${count.index + 1}" }
}
resource "aws_nat_gateway" "az" {
  count         = local.nat_mode == "nat_gateway_per_az" ? 2 : 0
  allocation_id = aws_eip.nat_az[count.index].id
  subnet_id     = aws_subnet.public[count.index].id
  depends_on    = [aws_internet_gateway.igw]
  tags          = { Name = "${var.project_prefix}-nat-gw-${count.index + 1}" }
}
resource "aws_route_table" "app_az" {
  count  = local.nat_mode == "nat_gateway_per_az" ? 2 : 0
  vpc_id = aws_vpc.main.id
  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.az[count.index].id
  }
  tags = { Name = "${var.project_prefix}-app-egress-${count.index + 1}" }
}
