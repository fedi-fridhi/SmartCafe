# Dot-source from L6 scripts. Windows PowerShell 5.1.
$ErrorActionPreference='Stop'
$env:AWS_PAGER=''
function Invoke-L6Aws {
    param([Parameter(Mandatory=$true)][string[]]$Arguments)
    $result = & aws @Arguments --region $script:L6Region --no-cli-pager
    if ($LASTEXITCODE -ne 0) { throw ('AWS CLI failed: '+($Arguments[0..1] -join ' ')+'. Check permissions and session.') }
    return ($result -join "`n")
}
function Initialize-L6 {
    $dir=Split-Path $PSScriptRoot -Parent
    Push-Location $dir
    try {
        $out = & terraform output -json
        if($LASTEXITCODE -ne 0){throw 'Terraform output failed; deploy L6 first.'}
        $script:L6Out=($out -join "`n") | ConvertFrom-Json
    } finally { Pop-Location }
    $script:L6Region=$script:L6Out.l6_region.value
    if($script:L6Out.app_asg_name.value){throw 'Legacy L6 scripts are singleton-only. Use scripts/python/cloudwatch_test.py for HA; no disruptive test started.'}
    $script:L6Instance=$script:L6Out.app_instance_id.value
    if(!$script:L6Region -or $script:L6Instance -notmatch '^i-[a-f0-9]+$'){throw 'Missing L6 region or instance ID.'}
    $null=Invoke-L6Aws @('sts','get-caller-identity','--output','json')
    $ping=Invoke-L6Aws @('ssm','describe-instance-information','--filters',"Key=InstanceIds,Values=$script:L6Instance",'--query','InstanceInformationList[0].PingStatus','--output','text')
    if($ping -ne 'Online'){throw 'SSM instance not Online. No test started.'}
}
function Invoke-L6Remote {
    param([Parameter(Mandatory=$true)][string]$Command)
    $tmp=Join-Path ([IO.Path]::GetTempPath()) ('smartcafe-l6-'+[guid]::NewGuid().ToString('N')+'.json')
    $inputJson=@{InstanceIds=@($script:L6Instance);DocumentName='AWS-RunShellScript';TimeoutSeconds=60;Parameters=@{commands=@($Command);executionTimeout=@('60')}} | ConvertTo-Json -Depth 5
    try {
        [IO.File]::WriteAllText($tmp,$inputJson,[Text.UTF8Encoding]::new($false))
        $id=Invoke-L6Aws @('ssm','send-command','--cli-input-json',('file://'+$tmp),'--query','Command.CommandId','--output','text')
    } finally { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
    $deadline=(Get-Date).AddSeconds(100)
    do {
        # InvocationDoesNotExist is possible during the first few seconds. Never print command output.
        $status=& aws ssm get-command-invocation --command-id $id --instance-id $script:L6Instance --region $script:L6Region --query Status --output text --no-cli-pager 2>$null
        if($LASTEXITCODE -eq 0){
            if($status -eq 'Success'){return}
            if($status -in @('Failed','Cancelled','TimedOut','Cancelling')){throw "SSM command $status (ID $id); inspect only sanitized diagnostics."}
        }
        Start-Sleep -Seconds 3
    } while((Get-Date) -lt $deadline)
    throw "SSM command status timeout (ID $id). Remote recovery remains bounded."
}
function Get-L6Alarm {
    param([string]$Alarm)
    if(!$Alarm){throw 'Alarm not deployed.'}
    Invoke-L6Aws @('cloudwatch','describe-alarms','--alarm-names',$Alarm,'--query','MetricAlarms[0].StateValue','--output','text')
}
function Wait-L6Alarm {
    param([string]$Alarm,[string]$Expected,[int]$Seconds=480)
    $deadline=(Get-Date).AddSeconds($Seconds)
    do {
        $state=Get-L6Alarm $Alarm
        Write-Host "$Alarm : $state (expected $Expected)"
        if($state -eq $Expected){return}
        Start-Sleep -Seconds 15
    } while((Get-Date) -lt $deadline)
    throw "Alarm did not reach $Expected in the test window. Check actual CloudWatch metrics."
}
function Assert-L6Http {
    $url=$script:L6Out.application_url.value
    if($url -notmatch '^http://[A-Za-z0-9.-]+$'){throw 'Expected HTTP ALB URL.'}
    & curl.exe --silent --fail --max-time 15 -o NUL "$url/api/healthz"
    if($LASTEXITCODE -ne 0){throw 'Application health check failed.'}
}
