# SmartCafe L5 - Linux-compatible ZIP packaging (Windows PowerShell 5.1)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
# Fail early if the S3 dependency is absent from the existing npm lockfile.
$backendLock = Get-Content -Raw (Join-Path $root 'backend/package-lock.json') | ConvertFrom-Json
if (-not $backendLock.packages.PSObject.Properties['node_modules/@aws-sdk/client-s3']) {
    throw 'Backend lockfile incomplete: run npm install --package-lock-only --ignore-scripts in backend, then npm ci and npm run build before packaging.'
}
$destination = Join-Path $root 'terraform-l5/app_artifacts/smartcafe-app.zip'
$staging = Join-Path $env:TEMP ('smartcafe-l5-' + [guid]::NewGuid().ToString('N'))
$tempZip = $destination + '.tmp'
$excluded = @('node_modules','.env','.env.local','.env.production','.env.development','dist','.output','.tanstack','.vite','.git')
function Copy-AppTree($source, $target) {
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    foreach ($item in (Get-ChildItem -LiteralPath $source -Force)) {
        if ($excluded -contains $item.Name -or $item.Name -like '.env.*' -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { continue }
        $out = Join-Path $target $item.Name
        if ($item.PSIsContainer) { Copy-AppTree $item.FullName $out }
        else { Copy-Item -LiteralPath $item.FullName -Destination $out }
    }
}
try {
    New-Item -ItemType Directory -Path $staging | Out-Null
    New-Item -ItemType Directory -Path (Split-Path $destination -Parent) -Force | Out-Null
    foreach ($name in @('backend','frontendcafe')) {
        Copy-AppTree (Join-Path $root $name) (Join-Path $staging $name)
    }
    Copy-Item (Join-Path $root 'terraform-l5/scripts/schema-nouvelle-base.sql') (Join-Path $staging 'schema.sql')
    $backup = Join-Path $root 'terraform-l5/private/smartcafe-export-backup.sql'
    if (Test-Path -LiteralPath $backup) {
        Copy-Item -LiteralPath $backup -Destination (Join-Path $staging 'restore.sql')
        Write-Host 'Sauvegarde privee incluse pour une base neuve uniquement.'
    }
    if (Test-Path -LiteralPath $tempZip) { Remove-Item -LiteralPath $tempZip -Force }
    $zip = [IO.Compression.ZipFile]::Open($tempZip, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($file in (Get-ChildItem -LiteralPath $staging -Recurse -Force -File)) {
            $entry = $file.FullName.Substring($staging.Length + 1).Replace('\','/')
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $entry, [IO.Compression.CompressionLevel]::Optimal) | Out-Null
        }
    } finally { $zip.Dispose() }
    $zip = [IO.Compression.ZipFile]::OpenRead($tempZip)
    try {
        $names = @($zip.Entries | ForEach-Object { $_.FullName })
        if (@($names | Where-Object { $_.Contains('\') }).Count -gt 0) { throw 'Invalid Windows separators in ZIP.' }
        foreach ($required in @('backend/package.json','backend/package-lock.json','frontendcafe/package.json','schema.sql')) {
            if ($names -cnotcontains $required) { throw "Missing ZIP entry: $required" }
        }
        if ((Test-Path -LiteralPath $backup) -and ($names -cnotcontains 'restore.sql')) { throw 'Missing SQL backup in ZIP.' }
    } finally { $zip.Dispose() }
    Move-Item -LiteralPath $tempZip -Destination $destination -Force
    Write-Host 'Archive ZIP compatible Linux: verification OK.' -ForegroundColor Green
    Write-Host "Archive applicative creee: $destination"
} finally {
    if (Test-Path -LiteralPath $staging) { Remove-Item -LiteralPath $staging -Recurse -Force }
    if (Test-Path -LiteralPath $tempZip) { Remove-Item -LiteralPath $tempZip -Force }
}
