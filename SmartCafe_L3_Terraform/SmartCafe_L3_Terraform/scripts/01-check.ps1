$ErrorActionPreference = 'Stop'
$infra = Join-Path $PSScriptRoot '..\infra'
if (-not (Get-Command terraform -ErrorAction SilentlyContinue)) { throw 'Terraform non installe / absent du PATH.' }
if (-not (Get-Command aws -ErrorAction SilentlyContinue)) { throw 'AWS CLI non installe / absent du PATH.' }
terraform version
aws sts get-caller-identity
if ($LASTEXITCODE -ne 0) { throw 'AWS Academy credentials invalides ou expires. Demarrer Learner Lab et recuperer de nouvelles credentials.' }
Write-Host 'Verification region: us-east-1 seulement. Aucun deploiement execute.'
