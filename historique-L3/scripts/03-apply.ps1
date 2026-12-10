$ErrorActionPreference = 'Stop'
$infra = (Resolve-Path (Join-Path $PSScriptRoot '..\infra')).Path
Push-Location $infra
try {
  if (-not (Test-Path 'l3.tfplan')) { throw 'Lancer scripts/02-plan.ps1 avant apply.' }
  Write-Host 'ATTENTION : cree des ressources AWS facturables. Verifiez Learner Lab et le plan.'
  $answer = Read-Host 'Tapez DEPLOYER pour autoriser terraform apply'
  if ($answer -cne 'DEPLOYER') { throw 'Operation annulee.' }
  terraform apply l3.tfplan
  if ($LASTEXITCODE -ne 0) { throw 'terraform apply failed' }
  terraform output
} finally { Pop-Location }
