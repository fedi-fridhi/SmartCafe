import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch
root = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(root/'lambda'))
sys.path.insert(0, str(root/'scripts/python'))
from nat_failover import reconcile
from vault_terraform import credential_env
from cloudwatch_test import inspect

class Failover(unittest.TestCase):
    def setUp(self):
        self.ec2, self.cw, self.ssm, self.sns = (Mock() for _ in range(4))
        self.config = {'topic':'topic','nats':[{'id':'a','eni':'ea','ip':'1.2.3.4','alarm':'a'},{'id':'b','eni':'eb','ip':'1.2.3.5','alarm':'b'}],'routes':[{'id':'ra','subnet':'sa'},{'id':'rb','subnet':'sb'}]}
        self.cw.describe_alarms.return_value={'MetricAlarms':[{'AlarmName':'a','StateValue':'ALARM'},{'AlarmName':'b','StateValue':'OK'}]}
    @patch('nat_failover.healthy', return_value=True)
    @patch('nat_failover.route_target', side_effect=lambda e,r: {'ra':'ea','rb':'eb'}[r])
    @patch('nat_failover.app_ids', return_value=['app'])
    @patch('nat_failover.probe', return_value=True)
    def test_switch(self, *_):
        r=reconcile(self.ec2,self.cw,self.ssm,self.sns,self.config)
        self.assertEqual(r['status'],'changed')
        self.ec2.replace_route.assert_called_once_with(RouteTableId='ra',DestinationCidrBlock='0.0.0.0/0',NetworkInterfaceId='eb')
        self.sns.publish.assert_called_once()
    @patch('nat_failover.healthy', return_value=False)
    def test_no_healthy_backup(self, *_):
        self.assertEqual(reconcile(self.ec2,self.cw,self.ssm,self.sns,self.config)['status'],'blocked-backup-health')
        self.ec2.replace_route.assert_not_called()
    @patch('nat_failover.healthy', return_value=True)
    @patch('nat_failover.route_target', return_value='eb')
    def test_idempotent(self, *_):
        self.assertEqual(reconcile(self.ec2,self.cw,self.ssm,self.sns,self.config)['status'],'already-failed-over')
        self.ec2.replace_route.assert_not_called()
    @patch('nat_failover.healthy', return_value=True)
    @patch('nat_failover.route_target', side_effect=lambda e,r: {'ra':'ea','rb':'eb'}[r])
    @patch('nat_failover.app_ids', return_value=['app'])
    @patch('nat_failover.probe', return_value=False)
    def test_no_egress_proof(self, *_):
        self.assertEqual(reconcile(self.ec2,self.cw,self.ssm,self.sns,self.config)['status'],'blocked-no-backup-egress-proof')
        self.ec2.replace_route.assert_not_called()
    def test_both_alarm(self):
        self.cw.describe_alarms.return_value['MetricAlarms'][1]['StateValue']='ALARM'
        self.assertEqual(reconcile(self.ec2,self.cw,self.ssm,self.sns,self.config)['status'],'no-action')
        self.ec2.replace_route.assert_not_called()

class Vault(unittest.TestCase):
    def test_sts(self):
        self.assertEqual(credential_env({'data':{'access_key':'x','secret_key':'y','security_token':'z'}})['AWS_SESSION_TOKEN'],'z')
    def test_kv(self):
        self.assertEqual(credential_env({'data':{'data':{'AWS_ACCESS_KEY_ID':'x','AWS_SECRET_ACCESS_KEY':'y','AWS_SESSION_TOKEN':'z'}}})['AWS_ACCESS_KEY_ID'],'x')
    def test_missing_token(self):
        with self.assertRaises(ValueError): credential_env({'data':{'access_key':'x','secret_key':'y'}})

class Monitor(unittest.TestCase):
    def test_missing_alarms(self):
        session=Mock(); cw=Mock(); sts=Mock()
        session.client.side_effect=lambda n: {'cloudwatch':cw,'sts':sts,'ec2':Mock()}[n]
        sts.get_caller_identity.return_value={'Account':'test'}
        cw.get_paginator.return_value.paginate.return_value=[{'MetricAlarms':[]}]
        r=inspect(session,{},'smartcafe-l5')
        self.assertEqual(len(r['missing_alarms']),4)
        self.assertFalse(r['notification_wiring_ok'])

if __name__=='__main__': unittest.main()
