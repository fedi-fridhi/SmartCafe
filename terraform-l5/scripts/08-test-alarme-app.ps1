param([switch]$Run)
. "$PSScriptRoot/l6-common.ps1"
if(!$Run){throw 'This test temporarily interrupts HTTP. Re-run with -Run during a demo maintenance window.'}
Initialize-L6
Assert-L6Http
$alarm=$script:L6Out.l6_alarm_app.value
if((Get-L6Alarm $alarm) -ne 'OK'){throw 'Wait for a real OK state before triggering the test.'}
$started=$false
try {
    $started=$true
    Invoke-L6Remote @'
set -eu
systemctl is-active --quiet nginx
# Recovery timer is armed and verified BEFORE stopping nginx. It survives loss of local CLI/SSM.
systemd-run --unit=smartcafe-l6-nginx-recovery --on-active=420s /usr/bin/systemctl start nginx
systemctl is-active --quiet smartcafe-l6-nginx-recovery.timer
systemctl stop nginx
'@
    Wait-L6Alarm $alarm 'ALARM' 400
    Write-Host 'REAL ALARM detected (zero healthy targets).' -ForegroundColor Green
} finally {
    if($started){
        try { Invoke-L6Remote 'set -e; systemctl start nginx; systemctl is-active --quiet nginx; systemctl stop smartcafe-l6-nginx-recovery.timer || true' }
        catch { Write-Warning 'Could not confirm immediate recovery. Remote timer should restart nginx; verify via SSM.' }
    }
}
Wait-L6Alarm $alarm 'OK' 480
Assert-L6Http
Write-Host 'Application restored; OK -> ALARM -> OK verified.' -ForegroundColor Green
