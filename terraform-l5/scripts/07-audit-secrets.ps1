param([string]$Gitleaks='gitleaks')
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if(!(Get-Command $Gitleaks -ErrorAction SilentlyContinue)){throw 'Install Gitleaks 8.x (winget install Gitleaks.Gitleaks), then retry. No audit certification yet.'}
$evidence=Join-Path $root 'terraform-l5/l6-evidence'
New-Item -ItemType Directory -Force -Path $evidence | Out-Null
$tmp=Join-Path ([IO.Path]::GetTempPath()) ('smartcafe-l6-audit-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
$summary=@()
$counts=[ordered]@{}
Push-Location $root
try {
    $commits=& git rev-list --all --reflog --count
    if($LASTEXITCODE -ne 0){throw 'Git history unavailable.'}
    $tracked=@(& git ls-files)
    if($LASTEXITCODE -ne 0){throw 'Git ls-files failed.'}
    $sensitive=@($tracked | Where-Object {$_ -match '(?i)(^|/)(\.env($|\.)|\.aws/|credentials(\.json)?$)|\.tfstate($|\.)|\.tfplan$|\.(pem|key|pfx|p12)$' -and $_ -notmatch '\.example$'})
    $raw=Join-Path $tmp 'history.json'
    # Keep report secret values out of stdout and final report, regardless of scanner redaction behavior.
    & $Gitleaks git --log-opts='--all --reflog --full-history --diff-merges=separate' --max-archive-depth=1 --redact=100 --report-format=json --report-path=$raw --exit-code=23 --no-banner --no-color --log-level=error . *> $null
    $code=$LASTEXITCODE
    if($code -notin @(0,23)){throw "Gitleaks history scan failed (code $code)."}
    if(Test-Path $raw){
        $items=(Get-Content -Raw $raw | ConvertFrom-Json)
        foreach($i in $items){if($null -ne $i){$summary+= [pscustomobject]@{Scope='history';Rule=$i.RuleID;File=$i.File;Line=$i.StartLine;Commit=$i.Commit}}}
    }
    $counts['history_exit']=$code
    # Scan the current tracked/untracked nonignored source tree, not state, .env, or dependencies.
    $stage=Join-Path $tmp 'worktree';New-Item -ItemType Directory -Path $stage|Out-Null
    $paths=@(& git -c core.quotepath=false ls-files --cached --others --exclude-standard | Select-Object -Unique)
    if($LASTEXITCODE -ne 0){throw 'Git worktree list failed.'}
    foreach($p in $paths){
        if($p -match '(?i)(^|/)(node_modules|\.terraform|\.git|dist|\.output|l6-evidence)(/|$)'){continue}
        $src=Join-Path $root $p
        if(!(Test-Path -LiteralPath $src -PathType Leaf)){continue}
        $item=Get-Item -LiteralPath $src
        if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){continue}
        if($p -match '(?i)(^|/)\.env($|\.)|\.tfstate($|\.)|\.tfplan$|\.(pem|key|pfx|p12)$' -and $p -notmatch '\.example$'){continue}
        $dest=Join-Path $stage $p;New-Item -ItemType Directory -Force -Path (Split-Path $dest -Parent)|Out-Null
        Copy-Item -LiteralPath $src -Destination $dest
    }
    $raw2=Join-Path $tmp 'worktree.json'
    & $Gitleaks dir --redact=100 --report-format=json --report-path=$raw2 --exit-code=23 --no-banner --no-color --log-level=error $stage *> $null
    $code2=$LASTEXITCODE
    if($code2 -notin @(0,23)){throw "Gitleaks worktree scan failed (code $code2)."}
    if(Test-Path $raw2){foreach($i in (Get-Content -Raw $raw2 | ConvertFrom-Json)){if($null -ne $i){$summary+=[pscustomobject]@{Scope='worktree';Rule=$i.RuleID;File=$i.File;Line=$i.StartLine;Commit=$null}}}}
    $counts['worktree_exit']=$code2
    # Inspect the CURRENT deployment ZIP (not the old archive), without extracting it into the repo.
    $zip=Join-Path $root 'terraform-l5/app_artifacts/smartcafe-app.zip'
    if(!(Test-Path -LiteralPath $zip)){throw 'Current application ZIP missing; package it before certifying.'}
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive=[IO.Compression.ZipFile]::OpenRead($zip)
    try{$badZip=@($archive.Entries | Where-Object {$_.FullName -match '(?i)(^|/)(\.env($|\.)|\.aws/|credentials(\.json)?$)|\.tfstate($|\.)|\.tfplan$|\.(pem|key|pfx|p12)$' -and $_.FullName -notmatch '\.example$'} | ForEach-Object {$_.FullName})}finally{$archive.Dispose()}
    $raw3=Join-Path $tmp 'package.json'
    & $Gitleaks dir --max-archive-depth=1 --redact=100 --report-format=json --report-path=$raw3 --exit-code=23 --no-banner --no-color --log-level=error $zip *> $null
    $code3=$LASTEXITCODE
    if($code3 -notin @(0,23)){throw "Gitleaks package scan failed (code $code3)."}
    if(Test-Path $raw3){foreach($i in (Get-Content -Raw $raw3 | ConvertFrom-Json)){if($null -ne $i){$summary+=[pscustomobject]@{Scope='package';Rule=$i.RuleID;File=$i.File;Line=$i.StartLine;Commit=$null}}}}
    $counts['package_exit']=$code3
    $report=[ordered]@{Generated=(Get-Date).ToString('o');Commits=$commits;Scans=$counts;TrackedSensitivePaths=$sensitive;SensitiveZipPaths=$badZip;Findings=$summary;Limitations='Local refs/reflogs only; not proof of absence; scanner may miss binary/encoded/custom secrets; rotate real findings and review manually.'}
    $report | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 (Join-Path $evidence 'audit-git-masque.json')
    Write-Host "Audit complete: $($summary.Count) findings; $($sensitive.Count) sensitive tracked paths. Report: terraform-l5/l6-evidence/audit-git-masque.json"
    if($code -eq 23 -or $code2 -eq 23 -or $code3 -eq 23 -or $sensitive.Count -gt 0 -or $badZip.Count -gt 0){throw 'Audit requires manual review/rotation. No clean-history claim.'}
    Write-Host 'No findings by configured scanner; coverage limitations still apply.' -ForegroundColor Green
} finally { Pop-Location; Remove-Item -LiteralPath $tmp -Recurse -Force }
