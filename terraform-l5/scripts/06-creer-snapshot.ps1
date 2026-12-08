param([string]$Region='us-east-1',[string]$DbId='smartcafe-l5-mysql')
$ErrorActionPreference='Stop'
$id = 'smartcafe-preuve-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
aws rds create-db-snapshot --db-instance-identifier $DbId --db-snapshot-identifier $id --region $Region --output table
if ($LASTEXITCODE -ne 0) { throw 'Création du snapshot échouée.' }
aws rds wait db-snapshot-completed --db-snapshot-identifier $id --region $Region
if ($LASTEXITCODE -ne 0) { throw 'Snapshot non terminé.' }
Write-Host "Snapshot prêt: $id"
