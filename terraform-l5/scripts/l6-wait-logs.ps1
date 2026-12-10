param([Parameter(Mandatory=$true)][string]$Region,[Parameter(Mandatory=$true)][string]$InstanceId,[Parameter(Mandatory=$true)][string]$GroupPrefix,[int]$WaitSeconds=360)
$ErrorActionPreference='Stop'
$env:AWS_PAGER=''
# Nginx error group may legitimately have no event: verify it separately when testing.
$required=@('backend','frontend','nginx/access','system','bootstrap')
$deadline=(Get-Date).AddSeconds($WaitSeconds)
$pending=@($required)
do {
    $next=@()
    foreach($name in $pending){
        $group="$GroupPrefix/$name"
        # Query metadata only. GetLogEvents returns actual log count without printing messages.
        $n=& aws logs get-log-events --log-group-name $group --log-stream-name $InstanceId --limit 1 --start-from-head --region $Region --query 'length(events)' --output text --no-cli-pager 2>$null
        if($LASTEXITCODE -ne 0 -or $n -notmatch '^\d+$' -or [int]$n -lt 1){$next+= $name}
    }
    $pending=@($next)
    if($pending.Count -eq 0){Write-Host 'L6: application and system logs received in CloudWatch.' -ForegroundColor Green;exit 0}
    Write-Host ('L6: waiting for streams: '+($pending -join ', '))
    Start-Sleep -Seconds 15
} while((Get-Date) -lt $deadline)
throw ('L6 log delivery not verified: '+($pending -join ', ')+'. Check LabInstanceProfile permissions, agent status and network via SSM. App may already be healthy; do not destroy.')
