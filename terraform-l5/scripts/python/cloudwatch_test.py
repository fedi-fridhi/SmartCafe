"""Read-only checks by default. Inputs: explicit local Terraform output JSON.
Do not share raw Terraform output/state; report omits secrets and email addresses.
"""
import argparse
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
import boto3
from botocore.exceptions import BotoCoreError, ClientError


def inspect(session, outputs, prefix):
    def value(key, default=None):
        return outputs.get(key, {}).get('value', default)
    report = {}
    errors = []
    def check(name, fn):
        try:
            report[name] = fn()
        except (ClientError, BotoCoreError) as exc:
            errors.append({'check': name, 'error': exc.response['Error']['Code'] if isinstance(exc, ClientError) else type(exc).__name__})
    cw = session.client('cloudwatch')
    ec2 = session.client('ec2')
    check('identity', lambda: {'account_verified': bool(session.client('sts').get_caller_identity()['Account'])})
    def alarms():
        rows = [a for page in cw.get_paginator('describe_alarms').paginate(AlarmNamePrefix=prefix + '-') for a in page['MetricAlarms']]
        return [{'name': a['AlarmName'], 'state': a['StateValue'], 'actions_enabled': a['ActionsEnabled'], 'alarm_sns': a.get('AlarmActions', []), 'ok_sns': a.get('OKActions', [])} for a in rows]
    check('alarms', alarms)
    topic = value('alert_topic_arn')
    if topic:
        def subscriptions():
            sns = session.client('sns')
            rows = [s for p in sns.get_paginator('list_subscriptions_by_topic').paginate(TopicArn=topic) for s in p['Subscriptions'] if s['Protocol'] == 'email']
            return {'confirmed': sum(s['SubscriptionArn'] not in ('PendingConfirmation', 'Deleted') for s in rows), 'pending': sum(s['SubscriptionArn'] == 'PendingConfirmation' for s in rows)}
        check('sns', subscriptions)
    if value('l6_target_group_arn'):
        check('targets', lambda: [{'id': t['Target']['Id'], 'state': t['TargetHealth']['State']} for t in session.client('elbv2').describe_target_health(TargetGroupArn=value('l6_target_group_arn'))['TargetHealthDescriptions']])
    if report.get('targets'):
        check('app_instance_status', lambda: [{'id': i['InstanceId'], 'state': i['InstanceState']['Name'], 'system': i['SystemStatus']['Status'], 'instance': i['InstanceStatus']['Status']} for i in ec2.describe_instance_status(InstanceIds=[t['id'] for t in report['targets']], IncludeAllInstances=True)['InstanceStatuses']])
    if value('nat_gateway_ids'):
        check('nat_gateways', lambda: [{'id': g['NatGatewayId'], 'state': g['State']} for g in ec2.describe_nat_gateways(NatGatewayIds=value('nat_gateway_ids'))['NatGateways']])
    if value('app_asg_name'):
        check('asg', lambda: [{'name': g['AutoScalingGroupName'], 'desired': g['DesiredCapacity'], 'instances': [{'id': i['InstanceId'], 'health': i['HealthStatus'], 'lifecycle': i['LifecycleState']} for i in g['Instances']]} for g in session.client('autoscaling').describe_auto_scaling_groups(AutoScalingGroupNames=[value('app_asg_name')])['AutoScalingGroups']])
    if value('nat_route_table_ids'):
        check('nat_routes', lambda: [{'table': t['RouteTableId'], 'routes': [{k: r[k] for k in ('State','NetworkInterfaceId','NatGatewayId') if k in r} for r in t['Routes'] if r.get('DestinationCidrBlock') == '0.0.0.0/0']} for t in ec2.describe_route_tables(RouteTableIds=value('nat_route_table_ids'))['RouteTables']])
    if value('nat_instance_ids'):
        check('nat_status', lambda: [{'id': i['InstanceId'], 'state': i['InstanceState']['Name'], 'system': i['SystemStatus']['Status'], 'instance': i['InstanceStatus']['Status']} for i in ec2.describe_instance_status(InstanceIds=value('nat_instance_ids'), IncludeAllInstances=True)['InstanceStatuses']])
    def metric(namespace, name, dimensions):
        end = datetime.now(timezone.utc)
        points = cw.get_metric_statistics(Namespace=namespace, MetricName=name, Dimensions=[{'Name': k, 'Value': v} for k,v in dimensions.items()], StartTime=end-timedelta(minutes=30), EndTime=end, Period=300, Statistics=['Average'])['Datapoints']
        return max(points, key=lambda p:p['Timestamp'])['Average'] if points else None
    if value('app_asg_name') or value('app_instance_id'):
        dims = {'AutoScalingGroupName': value('app_asg_name')} if value('app_asg_name') else {'InstanceId': value('app_instance_id')}
        check('app_cpu', lambda: metric('AWS/EC2','CPUUtilization',dims))
    if value('l6_db_identifier'):
        db = value('l6_db_identifier')
        check('rds', lambda: [{'state': d['DBInstanceStatus'], 'private': not d['PubliclyAccessible'], 'multi_az': d['MultiAZ']} for d in session.client('rds').describe_db_instances(DBInstanceIdentifier=db)['DBInstances']])
        check('rds_cpu', lambda: metric('AWS/RDS','CPUUtilization',{'DBInstanceIdentifier':db}))
    if value('l6_log_groups'):
        def logs():
            client = session.client('logs')
            return {name: bool(client.describe_log_streams(logGroupName=group, orderBy='LastEventTime', descending=True, limit=1)['logStreams']) for name,group in value('l6_log_groups').items()}
        check('log_streams_exist', logs)
    report['errors'] = errors
    required = [prefix+'-'+x for x in ('no-healthy-targets','ec2-high-cpu','http-5xx','rds-storage-low')]
    rows = {a['name']:a for a in report.get('alarms', [])}
    report['missing_alarms'] = [a for a in required if a not in rows]
    report['notification_wiring_ok'] = bool(topic and all(a in rows and rows[a]['actions_enabled'] and topic in rows[a]['alarm_sns'] and topic in rows[a]['ok_sns'] for a in required))
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--outputs', type=Path, required=True)
    parser.add_argument('--region', default='us-east-1')
    parser.add_argument('--prefix', default='smartcafe-l5')
    parser.add_argument('--report', type=Path)
    parser.add_argument('--send-test', action='store_true', help='Publish one SNS test, not an alarm transition')
    parser.add_argument('--confirm', action='store_true')
    args = parser.parse_args()
    data = json.loads(args.outputs.read_text(encoding='utf-8-sig'))
    session = boto3.Session(region_name=args.region)
    result = inspect(session, data, args.prefix)
    if args.send_test:
        if not args.confirm:
            parser.error('--send-test requires --confirm')
        topic = data.get('alert_topic_arn',{}).get('value')
        if not topic or not result.get('sns',{}).get('confirmed'):
            parser.error('Confirmed email subscription not verified')
        session.client('sns').publish(TopicArn=topic, Subject='SmartCafe test SNS', Message='Test de livraison SNS uniquement. Aucune panne simulée.')
        result['sns_test'] = 'published; receipt not verified'
    text = json.dumps(result, indent=2, ensure_ascii=False)
    if args.report:
        args.report.write_text(text, encoding='utf-8')
    print(text)
    if result['errors'] or result['missing_alarms']:
        return 2
    if not result['notification_wiring_ok'] or not result.get('sns',{}).get('confirmed') or any(a['state'] != 'OK' for a in result.get('alarms', [])):
        return 1
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
