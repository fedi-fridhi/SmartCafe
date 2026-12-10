#!/usr/bin/env python3
"""Export real journal metadata and allowlisted messages; never forward raw payloads.
Local systemd journal remains authoritative for detailed debugging via SSM.
"""
import datetime as dt
import json
import logging
from logging.handlers import RotatingFileHandler
import os
from pathlib import Path
import re
import subprocess
import time

BASE = Path('/var/log/smartcafe-l6')
STATE = Path('/var/lib/smartcafe-l6/cursor.json')
BOOT = Path('/proc/sys/kernel/random/boot_id').read_text().strip().replace('-', '')
FILES = ('backend', 'frontend', 'nginx-error', 'system', 'bootstrap')
# Only constants are emitted, never a capture group from an untrusted message.
RULES = [
    (r'Nest application successfully started', 'Nest application successfully started'),
    (r'Starting Nest application', 'Starting Nest application'),
    (r'RoutesResolver|RouterExplorer', 'Nest routing initialized'),
    (r'InstanceLoader', 'Nest dependency initialized'),
    (r'Listening on|Server listening', 'HTTP server listening'),
    (r'File e-mail indisponible', 'Email queue unavailable'),
    (r'Rappels de consommation indisponibles', 'Consumption reminders unavailable'),
    (r'Expiration des réservations indisponible', 'Reservation expiry unavailable'),
    (r'Adaptateur Redis indisponible|Synchronisation Redis indisponible', 'Redis unavailable'),
    (r'Bootstrap started', 'Bootstrap started'),
    (r'Bootstrap finished', 'Bootstrap finished'),
    (r'Bootstrap failed|FAILED at line', 'Bootstrap failed'),
    (r'connect\(\) failed|connection refused|ECONNREFUSED', 'Connection refused'),
    (r'upstream timed out|ETIMEDOUT', 'Upstream timed out'),
    (r'out of memory|oom-kill', 'Out of memory'),
    (r'AccessDenied|UnauthorizedOperation', 'AWS access denied'),
    (r'Failed to start|Main process exited|Failed with result', 'Service failure'),
    (r'Started |Starting ', 'Service startup'),
    (r'Stopped |Stopping ', 'Service shutdown'),
    (r'\bERROR\b|Exception|\[error\]', 'Error reported (details local only)'),
    (r'\bWARN(?:ING)?\b|\[warn\]', 'Warning reported (details local only)'),
]

def classify(entry):
    unit = entry.get('_SYSTEMD_UNIT', '')
    ident = entry.get('SYSLOG_IDENTIFIER', '')
    if ident == 'systemd' and entry.get('UNIT') in ('smartcafe-api.service', 'smartcafe-frontend.service'):
        unit = entry['UNIT']
    # Forwarding destination is fixed, and arbitrary unit/identifier text is never emitted.
    if ident == 'smartcafe_nginx_error':
        channel, source = 'nginx-error', 'nginx'
    elif unit == 'smartcafe-api.service':
        channel, source = 'backend', 'smartcafe-api'
    elif unit == 'smartcafe-frontend.service':
        channel, source = 'frontend', 'smartcafe-frontend'
    elif unit in ('cloud-final.service', 'cloud-init.service', 'cloud-config.service'):
        channel, source = 'bootstrap', 'cloud-init'
    elif unit in ('nginx.service', 'amazon-ssm-agent.service', 'amazon-cloudwatch-agent.service', 'systemd-journald.service', 'sshd.service'):
        channel, source = 'system', unit
    elif entry.get('_TRANSPORT') == 'kernel':
        channel, source = 'system', 'kernel'
    elif ident == 'systemd':
        channel, source = 'system', 'systemd'
    else:
        return None
    msg = entry.get('MESSAGE', '')
    if not isinstance(msg, str): msg = ''
    # Remove ANSI sequences before matching constants, but do not send the original message.
    msg = re.sub(r'\x1b\[[0-9;]*m', '', msg)
    try: priority = max(0, min(7, int(entry.get('PRIORITY', 6))))
    except (TypeError, ValueError): priority = 6
    if re.search(r'\bERROR\b|\[error\]|Exception', msg): priority = min(priority, 3)
    elif re.search(r'\bWARN(?:ING)?\b|\[warn\]', msg): priority = min(priority, 4)
    event = next((label for pattern, label in RULES if re.search(pattern, msg, re.I)), 'Journal event (details local only)')
    try: ts = dt.datetime.fromtimestamp(int(entry['__REALTIME_TIMESTAMP'])/1e6, dt.timezone.utc).isoformat()
    except (KeyError, TypeError, ValueError, OverflowError, OSError): ts = dt.datetime.now(dt.timezone.utc).isoformat()
    return channel, {'time':ts, 'source':source, 'priority':priority, 'event':event}

def main():
    BASE.mkdir(mode=0o750, parents=True, exist_ok=True)
    STATE.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.umask(0o027)
    handlers = {n: RotatingFileHandler(BASE/(n+'.jsonl'), maxBytes=8*1024*1024, backupCount=3, encoding='utf-8') for n in FILES}
    cursor = None
    try:
        saved = json.loads(STATE.read_text()); cursor = saved['cursor'] if saved['boot'] == BOOT else None
    except (OSError, ValueError, KeyError): pass
    cmd = ['journalctl','-b','--no-pager','--output=json','--follow']
    cmd += ['--after-cursor='+cursor, '--no-tail'] if cursor else ['--lines=2000']
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, text=True, encoding='utf-8', errors='replace')
    try:
        for line in proc.stdout:
            try: entry = json.loads(line)
            except ValueError: continue
            item = classify(entry)
            if item:
                channel, record = item
                handlers[channel].emit(logging.LogRecord('l6', logging.INFO, '', 0, json.dumps(record, ensure_ascii=True), (), None))
                if entry.get('__CURSOR'):
                    tmp = STATE.with_suffix('.tmp'); tmp.write_text(json.dumps({'boot':BOOT,'cursor':entry['__CURSOR']})); tmp.replace(STATE)
    finally:
        proc.terminate(); proc.wait(timeout=5)
        for handler in handlers.values(): handler.close()
    # An expired cursor should not permanently block the exporter.
    if proc.returncode not in (0, -15) and cursor:
        STATE.unlink(missing_ok=True)
    time.sleep(2)
    raise SystemExit(1)

if __name__ == '__main__': main()
