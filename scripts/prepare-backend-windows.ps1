# Configuration locale ; ne publiez jamais .env.
$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot '..\backend'
$envFile = Join-Path $backend '.env'
$example = Join-Path $backend '.env.example'
if (-not (Test-Path $envFile)) {
  if (-not (Test-Path $example)) { throw '.env.example introuvable' }
  Copy-Item $example $envFile
  $secret = node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  if ($LASTEXITCODE -ne 0 -or -not $secret) { throw 'Node.js non disponible pour generer le secret JWT' }
  $content = [System.IO.File]::ReadAllText($envFile)
  $content = $content.Replace('REPLACE_WITH_A_RANDOM_SECRET_GENERATED_LOCALLY', $secret.Trim())
  [System.IO.File]::WriteAllText($envFile, $content)
  Write-Host 'Fichier backend/.env cree avec un secret JWT aleatoire.'
} else {
  Write-Host 'backend/.env existe deja : aucune modification.'
}
Write-Host 'Verifiez DB_USERNAME, DB_PASSWORD et DB_DATABASE avant npm run start:dev.'
