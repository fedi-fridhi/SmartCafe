# Runtime route ownership is delegated ONLY in automatic failover mode.
resource "aws_route_table" "app_dual" {
  count  = local.nat_mode == "dual_instance_ha" ? 2 : 0
  vpc_id = aws_vpc.main.id
  tags   = { Name = "${var.project_prefix}-app-dual-${count.index + 1}" }
}
resource "aws_route" "dual_manual" {
  count                  = local.nat_mode == "dual_instance_ha" && !var.enable_nat_failover ? 2 : 0
  route_table_id         = aws_route_table.app_dual[count.index].id
  destination_cidr_block = "0.0.0.0/0"
  network_interface_id   = aws_instance.nat[count.index].primary_network_interface_id
}
resource "aws_route" "dual_automatic" {
  count                  = local.nat_mode == "dual_instance_ha" && var.enable_nat_failover ? 2 : 0
  route_table_id         = aws_route_table.app_dual[count.index].id
  destination_cidr_block = "0.0.0.0/0"
  network_interface_id   = aws_instance.nat[count.index].primary_network_interface_id
  lifecycle {
    ignore_changes = [network_interface_id]
  }
}
resource "aws_vpc_endpoint" "s3" {
  count             = var.enable_s3_gateway_endpoint ? 1 : 0
  vpc_id            = aws_vpc.main.id
  service_name      = "com.amazonaws.${var.region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = concat(aws_route_table.app[*].id, aws_route_table.app_dual[*].id, aws_route_table.app_az[*].id)
}
