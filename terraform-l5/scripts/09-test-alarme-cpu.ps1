param([switch]$Run)
. "$PSScriptRoot/l6-common.ps1"
if(!$Run){throw 'This test loads EC2 CPU temporarily. Re-run with -Run during the demo.'}
Initialize-L6
Assert-L6Http
$alarm=$script:L6Out.l6_alarm_cpu.value
if(!$alarm){throw 'Detailed CPU alarm disabled. Use 09b-test-alarme-http.ps1 instead.'}
if((Get-L6Alarm $alarm) -ne 'OK'){throw 'Wait for a real OK baseline before testing.'}
$started=$false
try {
    $started=$true
    Invoke-L6Remote @'
set -eu
# The transient service kills its complete cgroup after six minutes, even if SSM disconnects.
systemd-run --unit=smartcafe-l6-cpu --property=RuntimeMaxSec=360s --property=KillMode=control-group --property=Nice=10 /bin/bash -c 'for i in $(seq 1 $(nproc)); do yes >/dev/null & done; wait'
systemctl is-active --quiet smartcafe-l6-cpu.service
'@
    Wait-L6Alarm $alarm 'ALARM' 420
    Write-Host 'REAL CPU ALARM detected.' -ForegroundColor Green
} finally {
    if($started){try { Invoke-L6Remote 'systemctl stop smartcafe-l6-cpu.service || true; systemctl reset-failed smartcafe-l6-cpu.service || true' } catch {Write-Warning 'Remote CPU service has RuntimeMaxSec=360s; verify it stopped.'}}
}
Wait-L6Alarm $alarm 'OK' 600
Assert-L6Http
Write-Host 'CPU test completed; OK -> ALARM -> OK verified.' -ForegroundColor Green
