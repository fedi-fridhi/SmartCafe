"""Conservative failover: only a current EC2 failure alarm; prove backup egress.
No automatic failback. No instance stop/start or arbitrary route modification.
"""
import json
import os
import time
import boto3
from botocore.exceptions import ClientError


def probe(ssm, instance_id, expected_ip):
    # Command contains only a validated AWS public IPv4, no credentials.
    import ipaddress
    ip = str(ipaddress.IPv4Address(expected_ip))
    command = f'test "$(curl -4fsS --connect-timeout 4 --max-time 10 https://checkip.amazonaws.com/)" = "{ip}"'
    cid = ssm.send_command(InstanceIds=[instance_id], DocumentName="AWS-RunShellScript",
                           Parameters={"commands": [command], "executionTimeout": ["15"]},
                           TimeoutSeconds=30)["Command"]["CommandId"]
    for _ in range(12):
        time.sleep(2)
        try:
            status = ssm.get_command_invocation(CommandId=cid, InstanceId=instance_id)["Status"]
        except ClientError as exc:
            if exc.response['Error']['Code'] == 'InvocationDoesNotExist':
                continue
            raise
        if status == 'Success':
            return True
        if status in ('Failed', 'Cancelled', 'TimedOut', 'Cancelling'):
            return False
    return False


def route_target(ec2, route_id):
    routes = ec2.describe_route_tables(RouteTableIds=[route_id])["RouteTables"][0]["Routes"]
    return next((r.get("NetworkInterfaceId") for r in routes if r.get("DestinationCidrBlock") == "0.0.0.0/0"), None)


def healthy(ec2, instance_id):
    rows = ec2.describe_instance_status(InstanceIds=[instance_id], IncludeAllInstances=True)["InstanceStatuses"]
    return bool(rows and rows[0]["InstanceState"]["Name"] == "running" and
                all(rows[0][k]["Status"] == "ok" for k in ("InstanceStatus", "SystemStatus")))


def app_ids(ec2, subnet):
    pages = ec2.get_paginator("describe_instances").paginate(Filters=[
        {"Name": "subnet-id", "Values": [subnet]},
        {"Name": "instance-state-name", "Values": ["running"]},
        {"Name": "tag:Role", "Values": ["smartcafe-app"]}])
    return [i["InstanceId"] for p in pages for r in p["Reservations"] for i in r["Instances"]]


def reconcile(ec2, cw, ssm, sns, config):
    # Read current alarm state, not untrusted event payload. Serialized Lambda.
    alarms = cw.describe_alarms(AlarmNames=[n['alarm'] for n in config['nats']])["MetricAlarms"]
    states = {a['AlarmName']: a['StateValue'] for a in alarms}
    nats = config['nats']
    failed = [n for n in nats if states.get(n['alarm']) == 'ALARM']
    if len(failed) != 1:
        return {'status': 'no-action', 'failed': len(failed)}
    bad = failed[0]
    backup = next(n for n in nats if n['id'] != bad['id'])
    if states.get(backup['alarm']) != 'OK' or not healthy(ec2, backup['id']):
        return {'status': 'blocked-backup-health'}
    # Prove a running app actually exits through the backup NAT.
    candidates = [r for r in config['routes'] if route_target(ec2, r['id']) == backup['eni']]
    affected = [r for r in config['routes'] if route_target(ec2, r['id']) == bad['eni']]
    if not affected:
        return {'status': 'already-failed-over'}
    if not any(probe(ssm, i, backup['ip']) for r in candidates for i in app_ids(ec2, r['subnet'])[:1]):
        return {'status': 'blocked-no-backup-egress-proof'}
    changes = []
    for r in affected:
        # Recheck before writing; never overwrite unknown route targets.
        if route_target(ec2, r['id']) != bad['eni']:
            continue
        ec2.replace_route(RouteTableId=r['id'], DestinationCidrBlock='0.0.0.0/0', NetworkInterfaceId=backup['eni'])
        try:
            verified = route_target(ec2, r['id']) == backup['eni'] and any(probe(ssm, i, backup['ip']) for i in app_ids(ec2, r['subnet'])[:1])
        except ClientError:
            verified = False  # Route may be changed even if SSM has not reconnected.
        changes.append({'route': r['id'], 'verified': verified})
    result = {'status': 'changed', 'changes': changes, 'backup': backup['id']}
    sns.publish(TopicArn=config['topic'], Subject='SmartCafe NAT failover', Message=json.dumps(result))
    return result


def handler(event, context):
    config = json.loads(os.environ['FAILOVER_CONFIG'])
    result = reconcile(*(boto3.client(s) for s in ('ec2', 'cloudwatch', 'ssm', 'sns')), config)
    print(json.dumps(result))
    return result
