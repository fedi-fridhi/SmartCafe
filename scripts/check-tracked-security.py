"""Basic local scan, not a full secret scanner or history scan. Never print matches."""
import re
import subprocess
from pathlib import Path

patterns = [re.compile(x) for x in (r'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b', r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----', r'gh[pousr]_[A-Za-z0-9]{30,}', r'eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}')]
files = subprocess.check_output(['git','ls-files','-z']).decode().split('\0')
violations = []
for name in filter(None, files):
    p = Path(name)
    if not p.is_file(): continue
    if any(part in ('node_modules','.terraform','.aws','private','backups','__pycache__') for part in p.parts) or re.search(r'\.(tfstate(?:\..*)?|tfplan|tfvars(?:\.json)?|pem|key|p12|pfx|zip)$',name,re.I) or (p.name.startswith('.env') and not p.name.endswith('.example')):
        violations.append((name,'prohibited tracked file'));continue
    if p.stat().st_size > 2_000_000: continue
    try: text=p.read_text(encoding='utf-8-sig')
    except UnicodeError: continue
    if any(pattern.search(text) for pattern in patterns): violations.append((name,'secret-like pattern'))
for name, reason in violations: print(f'{reason}: {name}')
print(f'{len(violations)} finding(s); limited pattern scan only')
raise SystemExit(bool(violations))
