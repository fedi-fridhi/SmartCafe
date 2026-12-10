param(
    [Parameter(Mandatory=$true)][string]$ProjectRoot,
    [switch]$CheckOnly
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $ProjectRoot).Path
if (!(Test-Path -LiteralPath (Join-Path $root 'backend\src\main.ts')) -or !(Test-Path -LiteralPath (Join-Path $root 'frontendcafe\src\routes\reservation.tsx'))) { throw 'Le dossier ne ressemble pas au projet SmartCafe.' }
$source = $PSScriptRoot
$entries = @(Get-Content -LiteralPath (Join-Path $source 'CORRECTIF_MANIFEST.json') -Raw -Encoding UTF8 | ConvertFrom-Json)
function Get-NormalizedHash([string]$file) {
    $text = [System.IO.File]::ReadAllText($file).Replace("`r`n", "`n").Replace("`r", "`n")
    $hasher = [System.Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($hasher.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($text)))).Replace('-', '').ToLowerInvariant() }
    finally { $hasher.Dispose() }
}
$changes = @()
$conflicts = @()
foreach ($entry in $entries) {
    $rel = [string]$entry.path
    if ($rel -notmatch '^(backend/|frontendcafe/|documentation/(diagrams|audit)/|terraform-l5/|README\.md$|AGENTS\.md$|PROJECT_STATUS\.md$|DEMO_GUIDE\.md$|HANDOVER\.md$|TEST_REPORT\.md$|CLEANUP_REPORT\.md$)' -or $rel -match '(^|/)\.\.(/|$)|(^|/)node_modules(/|$)|\.tfstate|(^|/)\.terraform(/|$)|(^|/)\.env(?!\.example$)' -or [System.IO.Path]::IsPathRooted($rel)) { throw "Chemin inattendu: $rel" }
    $src = Join-Path $source $rel
    $dst = Join-Path $root $rel
    if (!(Test-Path -LiteralPath $src -PathType Leaf) -or (Get-NormalizedHash $src) -ne $entry.final) { throw "Archive incomplete ou modifiee: $rel" }
    if (Test-Path -LiteralPath $dst -PathType Leaf) {
        $actual = Get-NormalizedHash $dst
        if ($actual -eq $entry.final) { continue }
        if (@($entry.accepted) -notcontains $actual) { $conflicts += $rel; continue }
    } elseif (!$entry.allowMissing -or (Test-Path -LiteralPath $dst)) { $conflicts += $rel; continue }
    $changes += [PSCustomObject]@{ Rel=$rel; Source=$src; Target=$dst }
}
if ($conflicts.Count) {
    Write-Host 'CONFLITS : aucun fichier modifie. Conserver les modifications locales et faire une fusion ciblee.' -ForegroundColor Yellow
    $conflicts | ForEach-Object { Write-Host $_ }
    throw 'Le correctif ne peut pas etre applique automatiquement.'
}
Write-Host "$($changes.Count) fichier(s) a mettre a jour; $($entries.Count - $changes.Count) deja a jour."
if ($CheckOnly -or !$changes.Count) { return }
$backup = Join-Path ([System.IO.Path]::GetTempPath()) ('SmartCafe-correctif-backup-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $backup | Out-Null
# Make all backups before copying any source file.
$added = @()
foreach ($change in $changes) {
    if (Test-Path -LiteralPath $change.Target -PathType Leaf) {
        $saved = Join-Path $backup $change.Rel
        New-Item -ItemType Directory -Path (Split-Path $saved -Parent) -Force | Out-Null
        Copy-Item -LiteralPath $change.Target -Destination $saved
    } else { $added += $change.Rel }
}
$added | Set-Content -LiteralPath (Join-Path $backup 'new-files.txt') -Encoding UTF8
try {
    foreach ($change in $changes) {
        New-Item -ItemType Directory -Path (Split-Path $change.Target -Parent) -Force | Out-Null
        Copy-Item -LiteralPath $change.Source -Destination $change.Target -Force
    }
} catch {
    foreach ($change in $changes) {
        $saved = Join-Path $backup $change.Rel
        if (Test-Path -LiteralPath $saved -PathType Leaf) { Copy-Item -LiteralPath $saved -Destination $change.Target -Force }
        elseif (Test-Path -LiteralPath $change.Target -PathType Leaf) { Remove-Item -LiteralPath $change.Target -Force }
    }
    throw
}
Write-Host "Correctif applique. Sauvegarde des fichiers originaux : $backup" -ForegroundColor Green
Write-Host 'Aucune migration SQL ni commande Git distante executee.'
