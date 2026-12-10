"""Retrieve AWS credentials from Vault CLI and inject only into child process.
Vault authentication must already be established. No credential printing or persistence.
"""
import argparse
import json
import os
import subprocess


def credential_env(payload):
    data = payload['data']
    if isinstance(data.get('data'), dict):  # KV v2 (Learner Lab)
        data = data['data']
    access = data.get('access_key') or data.get('AWS_ACCESS_KEY_ID')
    secret = data.get('secret_key') or data.get('AWS_SECRET_ACCESS_KEY')
    token = data.get('security_token') or data.get('session_token') or data.get('AWS_SESSION_TOKEN')
    if not all(isinstance(v, str) and v for v in (access, secret, token)):
        raise ValueError('Temporary AWS credentials including session token required')
    return dict(AWS_ACCESS_KEY_ID=access, AWS_SECRET_ACCESS_KEY=secret, AWS_SESSION_TOKEN=token)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--path', required=True, help='Vault AWS creds path or KV v2 path')
    p.add_argument('--confirm-write', action='store_true')
    p.add_argument('command', nargs=argparse.REMAINDER)
    a = p.parse_args()
    command = a.command[1:] if a.command[:1] == ['--'] else a.command
    if not command or command[0] not in ('validate','plan','apply','output'):
        p.error('Allowed Terraform commands: validate, plan, apply, output')
    if command[0] in ('plan','apply') and not a.confirm_write:
        p.error('Explicit --confirm-write required for plan/apply')
    if any(x.startswith('-auto-approve') for x in command):
        p.error('Automatic approval prohibited')
    # No shell, no stdout/stderr from Vault (may contain sensitive material).
    proc = subprocess.run(['vault','read','-format=json',a.path], capture_output=True, text=True)
    if proc.returncode:
        raise SystemExit('Vault read failed; verify authentication and path')
    try:
        credentials = credential_env(json.loads(proc.stdout))
    except (ValueError, KeyError, TypeError):
        raise SystemExit('Vault response lacks temporary AWS credentials') from None
    env = os.environ.copy()
    for k in ('AWS_PROFILE','AWS_DEFAULT_PROFILE','AWS_SECURITY_TOKEN','VAULT_TOKEN'):
        env.pop(k, None)
    env.update(credentials)
    return subprocess.run(['terraform', *command], env=env).returncode

if __name__ == '__main__':
    raise SystemExit(main())
