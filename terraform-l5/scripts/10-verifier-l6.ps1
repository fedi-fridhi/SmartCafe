. "$PSScriptRoot/l6-common.ps1"
Initialize-L6
Assert-L6Http
Write-Host 'HTTP health: OK'
$ec2=Invoke-L6Aws @('ec2','describe-instances','--instance-ids',$script:L6Instance,'--query','Reservations[0].Instances[0].{State:State.Name,PublicIp:PublicIpAddress,IMDS:MetadataOptions.HttpTokens,Monitoring:Monitoring.State}','--output','json') | ConvertFrom-Json
if($ec2.State -ne 'running' -or $ec2.PublicIp -or $ec2.IMDS -ne 'required'){throw 'EC2 privacy/IMDS check failed.'}
Write-Host "EC2 private, IMDSv2 required; monitoring: $($ec2.Monitoring)"
$healthy=Invoke-L6Aws @('elbv2','describe-target-health','--target-group-arn',$script:L6Out.l6_target_group_arn.value,'--query','TargetHealthDescriptions[].TargetHealth.State','--output','text')
if($healthy -ne 'healthy'){throw "ALB target not healthy: $healthy"}
$listeners=Invoke-L6Aws @('elbv2','describe-listeners','--load-balancer-arn',$script:L6Out.l6_alb_arn.value,'--query','Listeners[].{Port:Port,Protocol:Protocol,Action:DefaultActions[0].Type}','--output','json') | ConvertFrom-Json
if(@($listeners).Count -ne 1 -or $listeners[0].Port -ne 80 -or $listeners[0].Protocol -ne 'HTTP' -or $listeners[0].Action -ne 'forward'){throw 'Expected only HTTP:80 forwarding.'}
$db=Invoke-L6Aws @('rds','describe-db-instances','--db-instance-identifier',$script:L6Out.l6_db_identifier.value,'--query','DBInstances[0].{State:DBInstanceStatus,Public:PubliclyAccessible,Encrypted:StorageEncrypted}','--output','json') | ConvertFrom-Json
if($db.State -ne 'available' -or $db.Public -or !$db.Encrypted){throw 'RDS private/encrypted check failed.'}
Write-Host 'ALB HTTP only; private encrypted RDS available.'
$groups=$script:L6Out.l6_log_groups.value
$pending=@()
$since=[DateTimeOffset]::UtcNow.AddMinutes(-30).ToUnixTimeMilliseconds()
foreach($p in $groups.PSObject.Properties){
    $n=Invoke-L6Aws @('logs','describe-log-groups','--log-group-name-prefix',$p.Value,'--query','logGroups[].logGroupName','--output','json') | ConvertFrom-Json
    if($p.Value -notin @($n)){throw "Missing log group $($p.Value)"}
    $names = Invoke-L6Aws @('logs','describe-log-streams','--log-group-name',$p.Value,'--log-stream-name-prefix',$script:L6Instance,'--query','logStreams[].logStreamName','--output','json') | ConvertFrom-Json
    $streams = '0'
    if ($script:L6Instance -in @($names)) {
        $streams = Invoke-L6Aws @('logs','get-log-events','--log-group-name',$p.Value,'--log-stream-name',$script:L6Instance,'--start-time',"$since",'--start-from-head','--limit','1','--query','length(events)','--output','text')
    }
    if($LASTEXITCODE -eq 0 -and $streams -match '^\d+$' -and [int]$streams -ge 1){Write-Host "$($p.Name): recent events"}
    else {Write-Warning "$($p.Name): no recent event (may be normal for errors or quiet services; verify actual ingestion)."; if($p.Name -ne 'nginx/error'){$pending+=$p.Name}}
}
$null=Invoke-L6Aws @('cloudwatch','get-dashboard','--dashboard-name',$script:L6Out.l6_dashboard_name.value,'--query','DashboardName','--output','text')
foreach($alarm in $script:L6Out.l6_alarm_names.value){Write-Host "$alarm : $(Get-L6Alarm $alarm)"}
# Never call get-parameter; describe-parameters only returns metadata.
$paramType=Invoke-L6Aws @('ssm','describe-parameters','--parameter-filters',"Key=Name,Option=Equals,Values=$($script:L6Out.l6_runtime_parameter_name.value)",'--query','Parameters[0].Type','--output','text')
if($paramType -ne 'SecureString'){throw 'Expected SecureString metadata; do not read its value.'}
Write-Host 'SSM SecureString metadata: OK'
$ids=@($script:L6Out.l6_security_groups.value.PSObject.Properties | ForEach-Object {$_.Value})
$rules=Invoke-L6Aws @('ec2','describe-security-group-rules','--filters',('Name=group-id,Values='+($ids -join ',')),'--query','SecurityGroupRules[].{Group:GroupId,Egress:IsEgress,Protocol:IpProtocol,From:FromPort,To:ToPort,IPv4:CidrIpv4,IPv6:CidrIpv6,SourceSG:ReferencedGroupInfo.GroupId}','--output','json') | ConvertFrom-Json
$sg=$script:L6Out.l6_security_groups.value
$violations=@()
$ports=@($script:L6Out.l6_outbound_ports.value)
$cidrs=@($script:L6Out.l6_http_cidrs.value)
$subnets=@($script:L6Out.l6_app_subnet_cidrs.value)
$optional=$script:L6Out.l6_optional_security_groups.value
foreach($r in @($rules)){
    if(!$r.Egress){
        if($r.Group -eq $sg.alb -and ($r.Protocol -ne 'tcp' -or $r.From -ne 80 -or $r.To -ne 80)){$violations+='ALB ingress outside HTTP 80'}
        if($r.Group -eq $sg.app -and ($r.Protocol -ne 'tcp' -or $r.From -ne 8080 -or $r.To -ne 8080 -or $r.SourceSG -ne $sg.alb)){$violations+='App ingress not restricted to ALB:8080'}
        if($r.Group -eq $sg.db -and ($r.Protocol -ne 'tcp' -or $r.From -ne 3306 -or $r.To -ne 3306 -or $r.SourceSG -ne $sg.app)){$violations+='DB ingress not restricted to App:3306'}
        if($r.From -eq 22 -or $r.Protocol -eq '-1'){$violations+='Unexpected SSH or unrestricted inbound rule'}
        if($r.Group -eq $sg.alb -and ($r.IPv4 -notin $cidrs -or $r.IPv6)){$violations+='Unexpected ALB source CIDR'}
        if($r.Group -eq $sg.nat -and ($r.Protocol -ne 'tcp' -or $r.From -ne $r.To -or $r.From -notin $ports -or $r.IPv4 -notin $subnets)){$violations+='Unexpected NAT ingress'}
    }
    else {
        if($r.Protocol -ne 'tcp' -or $r.From -ne $r.To){$violations+='Unexpected egress protocol/port range'}
        if($r.Group -eq $sg.alb -and ($r.From -ne 8080 -or $r.SourceSG -ne $sg.app)){$violations+='Unexpected ALB egress'}
        if($r.Group -eq $sg.db){$violations+='Unexpected RDS egress rule'}
        if($r.Group -eq $sg.nat -and ($r.From -notin $ports -or $r.IPv4 -ne '0.0.0.0/0')){$violations+='Unexpected NAT egress'}
        if($r.Group -eq $sg.app){
            $expected=($r.From -eq 3306 -and $r.SourceSG -eq $sg.db) -or ($r.From -in $ports -and $r.IPv4 -eq '0.0.0.0/0') -or ($optional.redis -and $r.From -eq 6379 -and $r.SourceSG -eq $optional.redis) -or ($optional.ssm -and $r.From -eq 443 -and $r.SourceSG -eq $optional.ssm)
            if(!$expected){$violations+='Unexpected App egress'}
        }
    }
    if($r.Group -eq $sg.alb -and !$r.Egress -and $r.IPv4 -eq '0.0.0.0/0'){Write-Warning 'Public HTTP exception ACTIVE; dummy data only.'}
}
$ev=Join-Path (Split-Path $PSScriptRoot -Parent) 'l6-evidence';New-Item -ItemType Directory -Force -Path $ev|Out-Null
$rules | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 (Join-Path $ev 'security-groups.json')
if($violations.Count){throw ($violations -join '; ')}
foreach($check in @(@{G=$sg.alb;E=$false;P=80},@{G=$sg.alb;E=$true;P=8080},@{G=$sg.app;E=$false;P=8080},@{G=$sg.app;E=$true;P=3306},@{G=$sg.db;E=$false;P=3306})){
    if(!(@($rules|Where-Object {$_.Group -eq $check.G -and $_.Egress -eq $check.E -and $_.From -eq $check.P}).Count)){throw 'Required SG rule missing.'}
}
Write-Host 'Expected ingress and egress constraints checked. Review exported matrix before sharing.'
if($pending.Count){Write-Warning ('Recent logs not confirmed: '+($pending -join ', '))}
Write-Host 'Read-only verification complete. Real alarm transitions and Git audit require separate scripts.'
