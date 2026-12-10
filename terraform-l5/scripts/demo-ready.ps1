param([string]$TargetGroup,[string]$Region,[string]$Url,[int]$MinimumHealthy=1)
$ErrorActionPreference='Stop'
# The AWS waiter alone is not enough: also check HTTP and the frontend.
$deadline=(Get-Date).AddMinutes(25)
while ((Get-Date) -lt $deadline) {
  $state= & aws elbv2 describe-target-health --target-group-arn $TargetGroup --region $Region --query 'TargetHealthDescriptions[].TargetHealth.State' --output text
  if ($LASTEXITCODE -ne 0) {throw 'AWS describe-target-health failed'}
  $healthyCount = @((($state -join ' ') -split '\s+') | Where-Object { $_ -eq 'healthy' }).Count
  if ($healthyCount -ge $MinimumHealthy) {
    & curl.exe --silent --fail --max-time 15 -o NUL "$Url/api/healthz"
    if ($LASTEXITCODE -eq 0) {
      & curl.exe --silent --fail --max-time 15 -o NUL "$Url/"
      if ($LASTEXITCODE -eq 0) {Write-Host "SmartCafe ready: $Url";exit 0}
    }
  }
  Write-Host "Target: $state - waiting for bootstrap / HTTP"
  Start-Sleep -Seconds 15
}
throw 'SmartCafe health check failed. Inspect EC2 bootstrap log via SSM; do not destroy before checking.'
