$ErrorActionPreference = 'Stop'
$infra = (Resolve-Path (Join-Path $PSScriptRoot '..\infra')).Path
if (-not (Test-Path (Join-Path $infra 'terraform.tfvars'))) { throw 'Copiez terraform.tfvars.example vers terraform.tfvars et renseignez votre IP publique /32.' }
Push-Location $infra
try {
  terraform init
  if ($LASTEXITCODE -ne 0) { throw 'terraform init failed' }
  terraform fmt -check
  if ($LASTEXITCODE -ne 0) { throw 'terraform fmt -check failed' }
  terraform validate
  if ($LASTEXITCODE -ne 0) { throw 'terraform validate failed' }
  terraform plan -out=l3.tfplan
  if ($LASTEXITCODE -ne 0) { throw 'terraform plan failed' }
  Write-Host 'Plan enregistre: infra/l3.tfplan. Aucun cout AWS cree par ce script.'
} finally { Pop-Location }
