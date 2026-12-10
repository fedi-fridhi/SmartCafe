param([switch]$Run)
. "$PSScriptRoot/l6-common.ps1"
if(!$Run){throw 'Re-run with -Run to issue controlled loopback HTTP 503 requests.'}
Initialize-L6
Assert-L6Http
$alarm=$script:L6Out.l6_alarm_http_5xx.value
if((Get-L6Alarm $alarm) -ne 'OK'){throw 'Wait for a real OK baseline before testing.'}
Invoke-L6Remote @'
set -eu
# Real 503 responses from a local-only test endpoint; no public traffic and no application shutdown.
for i in $(seq 1 8); do
  code=$(curl -sS --max-time 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:18080/l6-probe)
  test "$code" = 503
  sleep 1
done
'@
Wait-L6Alarm $alarm 'ALARM' 360
Wait-L6Alarm $alarm 'OK' 480
Assert-L6Http
Write-Host 'Real Nginx responses -> CloudWatch Logs -> metric filter -> alarm verified.' -ForegroundColor Green
