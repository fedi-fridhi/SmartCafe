param([Parameter(Mandatory=$true)][string]$Destination)
$ErrorActionPreference='Stop'
$repo='https://github.com/fedi-fridhi/SmartCafe.git'
$base='034efc380cc6d4bc6b2635b29c2104dd5cdec099'
$branch='refactor/terraform-ha-devsecops-cleanup'
$src=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if(Test-Path -LiteralPath $Destination){throw 'Destination must not exist; use a new directory.'}
git clone --branch smartcafe-final --single-branch $repo $Destination
if($LASTEXITCODE -ne 0){throw 'Clone failed'}
Push-Location $Destination
try {
  $head=(git rev-parse HEAD).Trim()
  if($head -ne $base){throw 'Remote base changed since audit. Recompare before copying.'}
  $remote=git ls-remote --heads origin "refs/heads/$branch"
  if($LASTEXITCODE -ne 0 -or $remote){throw 'Cannot verify branch is absent; do not overwrite it.'}
  git switch -c $branch
  if($LASTEXITCODE -ne 0){throw 'Branch creation failed'}
  $tracked=@(git -c core.quotepath=false ls-files)
  $missing=@($tracked | Where-Object { !(Test-Path -LiteralPath (Join-Path $src $_)) })
  Write-Host 'Files proposed for removal (review each before accepting):'
  $missing | ForEach-Object {Write-Host $_}
  if((Read-Host 'Type REVIEWED to remove these files in the NEW clone only') -cne 'REVIEWED'){throw 'Cancelled before copying'}
  foreach($file in $missing){git rm -- $file; if($LASTEXITCODE -ne 0){throw "git rm failed: $file"}}
  # No /MIR, no overwrite of original, no private/generated artifacts copied.
  robocopy $src (Get-Location).Path /E /XJ /XD .git node_modules .terraform private backups __pycache__ .venv dist .output coverage app_artifacts /XF '*.zip' '*.tfstate*' '*.tfplan' '*.tfvars' '*.tfvars.json' '*.pem' '*.key' '*.p12' '*.pfx' '.env' '.env.*' 'credentials.json' 'outputs-private.json' 'ha-report.json' | Out-Null
  if($LASTEXITCODE -ge 8){throw 'Robocopy failed'}
  foreach($file in Get-ChildItem -LiteralPath $src -Recurse -Force -File -Filter ".env*.example"){
    $relative=$file.FullName.Substring($src.Length+1)
    $target=Join-Path (Get-Location).Path $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $target -Parent) | Out-Null
    Copy-Item -LiteralPath $file.FullName -Destination $target -Force
  }
  git add -A
  if($LASTEXITCODE -ne 0){throw 'git add failed'}
  python scripts/check-tracked-security.py
  if($LASTEXITCODE -ne 0){throw 'Secret/file scan flagged a finding. Do not publish.'}
  git diff --cached --stat
  Write-Host 'Review git diff --cached, run Terraform fmt/validate and tests, then commit/push manually. No push was performed.'
} finally {Pop-Location}
