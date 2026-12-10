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
# Install SSM Agent if missing
if ! rpm -q amazon-ssm-agent >/dev/null 2>&1; then
    for i in $(seq 1 12); do
        if dnf install -y https://s3.us-east-1.amazonaws.com/amazon-ssm-us-east-1/latest/linux_amd64/amazon-ssm-agent.rpm; then
            break
        fi
        sleep 15
    done
fi

rpm -q amazon-ssm-agent
systemctl daemon-reload
systemctl enable --now amazon-ssm-agent
