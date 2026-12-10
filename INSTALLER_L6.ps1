param([string]$ProjectRoot='C:\Users\Fedif\Desktop\SmartCafe\SmartCafe',[switch]$SkipCleanup,[switch]$KeepPublicHttp,[switch]$DisableDetailedMonitoring)
$ErrorActionPreference='Stop'
$tf=Join-Path $ProjectRoot 'terraform-l5'
$payload=Join-Path $PSScriptRoot 'terraform-l5'
if(!(Test-Path (Join-Path $tf 'app.tf')) -or !(Test-Path (Join-Path $ProjectRoot 'backend/package.json'))){throw 'ProjectRoot must point to the existing SmartCafe project root.'}
function ReadText([string]$p){[IO.File]::ReadAllText($p)}
function PutText([string]$p,[string]$s){[IO.File]::WriteAllText($p,$s,[Text.UTF8Encoding]::new($false))}
function ReplaceOne([string]$s,[string]$pattern,[string]$value){
    $m=[regex]::Matches($s,$pattern)
    if($m.Count -ne 1){throw "Unexpected source pattern ($($m.Count)): $pattern. No files changed."}
    [regex]::Replace($s,$pattern,[System.Text.RegularExpressions.MatchEvaluator]{param($match) $value})
}
$a=ReadText (Join-Path $tf 'app.tf')
$d=ReadText (Join-Path $tf 'demo-automation.tf')
$db=ReadText (Join-Path $tf 'data.tf')
$sg=ReadText (Join-Path $tf 'security-group-rules.tf')
$boot=ReadText (Join-Path $tf 'cloud-init-app.sh.tftpl')
$j=ReadText (Join-Path $tf 'zz-demo.auto.tfvars.json') | ConvertFrom-Json
if(Test-Path (Join-Path $tf 'cloudwatch-logs.tf')){throw 'L6 already installed or conflicting file exists. Do not rerun blindly.'}
if($a -match 'resource\s+"aws_lb_listener"\s+"https"' -or $d -match 'aws_acm_certificate|demo_ca_directory' -or $sg -match 'resource\s+"aws_vpc_security_group_ingress_rule"\s+"alb_https"' -or $d -notmatch 'demo_url\s*=\s*"http://' -or $a -notmatch 'resource\s+"aws_lb_listener"\s+"http"' -or $a -notmatch 'type\s*=\s*"forward"' -or $d -notmatch 'resource\s+"terraform_data"\s+"demo_ready"'){throw 'This patch requires the CURRENT deployed V050 HTTP configuration, not the older HTTPS archive. No changes.'}
if($db -notmatch '(?m)^\s*storage_encrypted\s*=\s*true\b' -or $db -notmatch 'ignore_changes\s*=\s*\[snapshot_identifier\]' -or $db -notmatch 'skip_final_snapshot\s*=\s*false'){throw 'RDS V050 protection/restore configuration unexpected. No changes.'}
if($j.enable_asg -ne $false -or $j.enable_legacy_app -ne $true){throw 'L6 patch expects the existing single EC2 demo mode.'}
# Require known source anchors; do not blindly overwrite app.tf, data.tf or local HTTP IP settings.
if($a -match 'l6_bootstrap|l6_detailed_monitoring'){throw 'L6 app configuration already exists.'}
$a=ReplaceOne $a '(?m)^([ \t]*release_md5\s*=\s*filemd5\([^\r\n]+\))\r?$' (([regex]::Match($a,'(?m)^([ \t]*release_md5\s*=\s*filemd5\([^\r\n]+\))\r?$')).Groups[1].Value+"`n    l6_bootstrap = local.l6_bootstrap")
# Add EC2 monitoring to the existing app resource only (never NAT or launch template).
$needle='(?ms)^resource "aws_instance" "app"\s*\{.*?^\}'
$m=[regex]::Matches($a,$needle);if($m.Count -ne 1){throw 'Unexpected app EC2 resource.'}
$block=$m[0].Value
if($block -match '(?m)^\s*monitoring\s*='){throw 'Existing app monitoring assignment needs manual review.'}
$block=ReplaceOne $block '(?m)^([ \t]*user_data\s*=\s*local\.app_bootstrap)\r?$' "  monitoring = var.enable_cloudwatch_monitoring && var.l6_detailed_monitoring`n  user_data = local.app_bootstrap"
# Fail at plan time rather than AWS rejecting oversized user data. 21844 base64 chars <= 16383 bytes.
if($block -match '(?m)^\s*lifecycle\s*\{'){throw 'Existing app lifecycle needs manual review.'}
$guard=@'
  user_data_replace_on_change = true

  lifecycle {
    precondition {
      condition     = length(base64encode(local.app_bootstrap)) <= 21844
      error_message = "EC2 user_data exceeds safe 16 KiB limit; shorten bootstrap payload."
    }
  }
'@
$block=ReplaceOne $block '(?m)^[ \t]*user_data_replace_on_change\s*=\s*true\r?$' $guard
$a=ReplaceOne $a $needle $block
# Remove leftover comment only, not external TLS requirements.
$a=$a.Replace('HTTP Listener - Redirect to HTTPS','HTTP Listener - forward to application')
# If an actual redirect block survived in the HTTP listener, normalize only its default action.
$listenerPattern='(?ms)^resource "aws_lb_listener" "http"\s*\{.*?^\}'
$l=[regex]::Match($a,$listenerPattern).Value
if(!$l -or $l -notmatch 'port\s*=\s*80' -or $l -notmatch 'protocol\s*=\s*"HTTP"'){throw 'Unexpected HTTP listener.'}
if($l -match '(?m)^\s*redirect\s*\{'){
    $new=@'
resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.public.arn
  port              = 80
  protocol          = "HTTP"
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app.arn
  }
}
'@
    $a=ReplaceOne $a $listenerPattern $new
}
# Use compressed cloud-init payload, avoid Terraform parsing shell variables in new scripts.
$marker='(?m)^systemctl daemon-reload\r?\nnginx -t\r?$'
$insert=@'
# L6: optional monitoring bootstrap, compressed to stay within EC2 user-data limits.
L6_PAYLOAD='${l6_bootstrap}'
if [ -n "$L6_PAYLOAD" ]; then
  printf '%s' "$L6_PAYLOAD" | base64 -d | gzip -d > /tmp/smartcafe-l6-install.sh
  if ! bash /tmp/smartcafe-l6-install.sh; then
    echo '[SmartCafe L6] Logging setup failed; app startup continues. L6 delivery check will fail if logs are missing.' >&2
  fi
  rm -f /tmp/smartcafe-l6-install.sh
fi
systemctl daemon-reload
nginx -t
'@
$boot=ReplaceOne $boot $marker $insert
$j | Add-Member -NotePropertyName enable_cloudwatch_monitoring -NotePropertyValue $true -Force
$j | Add-Member -NotePropertyName l6_detailed_monitoring -NotePropertyValue (!$DisableDetailedMonitoring) -Force
$j | Add-Member -NotePropertyName enable_ssh_recovery -NotePropertyValue $false -Force
if(!$KeepPublicHttp -and @($j.demo_extra_cidrs) -contains '0.0.0.0/0'){
    $j.demo_extra_cidrs=@($j.demo_extra_cidrs | Where-Object {$_ -ne '0.0.0.0/0'})
    Write-Warning 'Removed public HTTP wildcard for L6 hardening; existing /32 entries preserved. Add teacher/group public IPv4 /32s. -KeepPublicHttp keeps an existing explicit demo exception.'
}
if(@($j.demo_extra_cidrs) -contains '0.0.0.0/0'){Write-Warning 'Public HTTP retained by explicit request: dummy accounts only. Not a secure production configuration.'}
$changes=[ordered]@{}
$changes['terraform-l5/app.tf']=$a
$changes['terraform-l5/cloud-init-app.sh.tftpl']=$boot
$changes['terraform-l5/zz-demo.auto.tfvars.json']=ConvertTo-Json -InputObject $j -Depth 10
# Do not change RDS, state, packaging, application sources, network egress or inactive optional features.
# Remove obsolete public-site TLS variables only if no active references remain.
$v=ReadText (Join-Path $tf 'variables.tf')
$active=(@(Get-ChildItem -LiteralPath $tf -Filter '*.tf' -File | Where-Object {$_.Name -notin @('variables.tf','app.tf')} | ForEach-Object {ReadText $_.FullName}) + @($a)) -join "`n"
foreach($name in @('acm_certificate_arn','public_app_url')){
    if($active -match ('\bvar\.'+[regex]::Escape($name)+'\b')){throw "Active reference to obsolete variable $name; review manually."}
    $pat='(?ms)^variable "'+$name+'"\s*\{.*?^\}\s*'
    if([regex]::Matches($v,$pat).Count -eq 1){$v=[regex]::Replace($v,$pat,"`n")}
    elseif([regex]::Matches($v,$pat).Count -gt 1){throw "Duplicate variable $name"}
}
$changes['terraform-l5/variables.tf']=$v
foreach($name in @('terraform.tfvars','terraform.tfvars.example')){
    $p=Join-Path $tf $name
    if(Test-Path $p){$s=ReadText $p;$new=[regex]::Replace($s,'(?m)^[ \t]*(acm_certificate_arn|public_app_url)\s*=\s*"[^"\r\n]*"[ \t]*(?:#.*)?\r?\n?','');if($new -ne $s){$changes[('terraform-l5/'+$name)]=$new}}
}
# Only replace the known old V049/V050 monitoring file, tolerating whitespace formatting.
$monitor=Join-Path $tf 'monitoring.tf'
if(!(Test-Path -LiteralPath $monitor)){throw 'Expected existing monitoring.tf not found.'}
$normalized=[regex]::Replace((ReadText $monitor),'\s+','')
$hasher=[Security.Cryptography.SHA256]::Create()
try{$hash=([BitConverter]::ToString($hasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($normalized)))).Replace('-','').ToLowerInvariant()}finally{$hasher.Dispose()}
if($hash -ne 'e1dcb22d8b69c7d876e17a2f28a8a967bb741759c6b223844df79dc789c95c46'){throw 'monitoring.tf differs from audited baseline. Preserve local edits and compare manually.'}
# Stage new files, fail if an unexpected file would be overwritten (monitoring.tf is intentionally replaced).
foreach($f in Get-ChildItem -LiteralPath $payload -File -Recurse){
    $rel='terraform-l5/'+$f.FullName.Substring($payload.Length+1).Replace('\','/')
    $target=Join-Path $ProjectRoot $rel
    if((Test-Path $target) -and $rel -ne 'terraform-l5/monitoring.tf'){throw "Unexpected destination already exists: $rel"}
    $changes[$rel]=ReadText $f.FullName
}
$ignore=Join-Path $ProjectRoot '.gitignore'
$ig=if(Test-Path $ignore){ReadText $ignore}else{''}
if($ig -notmatch '(?m)^terraform-l5/l6-evidence/\s*$'){$changes['.gitignore']=$ig+"`n# L6 generated evidence; review before sharing`nterraform-l5/l6-evidence/`n"}
$backup=Join-Path $env:LOCALAPPDATA ('SmartCafe/L6Backup-'+(Get-Date -Format yyyyMMdd-HHmmss)+'-'+[guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $backup -Force|Out-Null
# Back up every changed file. Never copy state or secrets into a distributed ZIP.
$existed=@{}; $archived=@(); $written=@()
foreach($rel in $changes.Keys){
    $p=Join-Path $ProjectRoot $rel;$existed[$rel]=Test-Path -LiteralPath $p
    if($existed[$rel]){$b=Join-Path $backup $rel;New-Item -ItemType Directory -Force -Path (Split-Path $b -Parent)|Out-Null;Copy-Item -LiteralPath $p -Destination $b}
}
Write-Host "Private backup: $backup"
try {
    foreach($rel in $changes.Keys){$p=Join-Path $ProjectRoot $rel;New-Item -ItemType Directory -Force -Path (Split-Path $p -Parent)|Out-Null;$written+= $rel;PutText $p $changes[$rel]}
    # Archive only explicitly known superseded artifacts; never touch state, application ZIP, .env, Git or snapshots.
    if(!$SkipCleanup){
        $obsolete=@('scripts/demo-leaf.ps1','app.tf.before-alb-bootstrap','app.tf.before-ebs-fix','network.tf.before-ebs-fix','alb-bootstrap.tfplan','smartcafe.tfplan','smartcafe-recovery.tfplan')
        foreach($f in $obsolete){
            $p=Join-Path $tf $f
            if(!(Test-Path -LiteralPath $p -PathType Leaf)){continue}
            $base=Split-Path $f -Leaf
            # Never move a script/backup still named by an active TF file or infrastructure script.
            $refs=@(Get-ChildItem -LiteralPath $tf -Filter '*.tf' -File)+@(Get-ChildItem -LiteralPath (Join-Path $tf 'scripts') -Filter '*.ps1' -File | Where-Object {$_.FullName -ne $p})
            $used=$false;foreach($r in $refs){if((ReadText $r.FullName).Contains($base)){$used=$true;break}}
            if($used){Write-Host "Retained referenced file: $f";continue}
            # Protect tracked files with user's uncommitted edits; ignored old plans can be archived.
            $st=& git -C $ProjectRoot status --porcelain -- ('terraform-l5/'+$f)
            if($LASTEXITCODE -ne 0){throw 'Git status failed during cleanup.'}
            if(@($st | Where-Object {$_ -and $_ -notmatch '^\?\?'}).Count){Write-Host "Retained modified tracked file: $f";continue}
            $dest=Join-Path $backup ('obsolete/terraform-l5/'+$f);New-Item -ItemType Directory -Force -Path (Split-Path $dest -Parent)|Out-Null
            Move-Item -LiteralPath $p -Destination $dest;$archived+=$f
        }
    }
    Push-Location $tf
    try {
        # No apply, destroy, state writes or repackaging. Existing working HTTP application artifact remains unchanged.
        & terraform init -input=false -lockfile=readonly
        if($LASTEXITCODE -ne 0){throw 'terraform init failed. Existing configuration restored.'}
        # Format changed .tf only; avoid modifying unrelated files.
        foreach($rel in $changes.Keys | Where-Object {$_ -like 'terraform-l5/*.tf'}){& terraform fmt (Join-Path $ProjectRoot $rel);if($LASTEXITCODE -ne 0){throw 'terraform fmt failed'}}
        & terraform validate
        if($LASTEXITCODE -ne 0){throw 'terraform validate failed.'}
    } finally {Pop-Location}
} catch {
    foreach($rel in $written){$p=Join-Path $ProjectRoot $rel;if($existed[$rel]){Copy-Item -LiteralPath (Join-Path $backup $rel) -Destination $p -Force}else{Remove-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue}}
    foreach($f in $archived){Move-Item -LiteralPath (Join-Path $backup ('obsolete/terraform-l5/'+$f)) -Destination (Join-Path $tf $f) -Force}
    Write-Warning 'Source files restored. AWS untouched. Backup retained.';throw
}
$report=[ordered]@{Version='V051-L6';Backup=$backup;ModifiedOrCreated=@($changes.Keys);Archived=$archived;TerraformValidate='passed on user machine';AWS='not changed'}
$report | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 (Join-Path $backup 'installation-report.json')
Write-Host 'L6 preparation complete; AWS untouched. Run terraform plan and verify no RDS replacement.' -ForegroundColor Green
