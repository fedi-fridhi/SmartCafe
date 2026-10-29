#!/bin/bash
set -euo pipefail
mkdir -p /opt/smartcafe-l3
cat > /opt/smartcafe-l3/index.html <<'HTML'
<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SmartCafé — L3</title><style>body{font:18px system-ui;background:#f6eee7;color:#38251c;display:grid;place-items:center;min-height:100vh;text-align:center}main{padding:3rem;background:white;border-radius:20px;box-shadow:0 8px 40px #0001}</style></head><body><main><h1>☕ SmartCafé</h1><p>Livrable L3 : EC2 créée par Terraform</p><small>VPC · Multi-AZ · Security Groups · Infrastructure as Code</small><p>Cette page est uniquement une démonstration d'infrastructure.</p></main></body></html>
HTML
cat > /etc/systemd/system/smartcafe-l3.service <<'UNIT'
[Unit]
Description=SmartCafe L3 minimal demonstration site
After=network.target
[Service]
Type=simple
WorkingDirectory=/opt/smartcafe-l3
ExecStart=/usr/bin/python3 -m http.server 80 --bind 0.0.0.0
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now smartcafe-l3.service
