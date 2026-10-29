$ErrorActionPreference = 'Stop'
$infra = (Resolve-Path (Join-Path $PSScriptRoot '..\infra')).Path
Push-Location $infra
try {
  Write-Host 'Destruction Terraform de TOUTES les ressources du module SmartCafe L3.'
  $answer = Read-Host 'Tapez DETRUIRE pour autoriser terraform destroy'
  if ($answer -cne 'DETRUIRE') { throw 'Operation annulee.' }
  terraform destroy
  if ($LASTEXITCODE -ne 0) { throw 'terraform destroy failed: inspectez le state et la console AWS.' }
  terraform state list
  if ($LASTEXITCODE -ne 0) { throw 'state check failed' }
  Write-Host 'Verifiez AUSSI EC2, VPC et volumes EBS dans AWS Console; la destruction de resources n efface pas forcement les frais deja acquis.'
} finally { Pop-Location }
