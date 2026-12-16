param(
  [string]$OutZip = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root "dist"

if (-not (Test-Path $src)) {
  throw "dist folder not found. Run 'npm run build' first."
}

if (-not $OutZip) {
  $OutZip = Join-Path $root "myfinance-react-pages.zip"
} elseif (-not [System.IO.Path]::IsPathRooted($OutZip)) {
  $OutZip = Join-Path $root $OutZip
}

if (Test-Path $OutZip) { Remove-Item $OutZip -Force }

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$zip = [System.IO.Compression.ZipFile]::Open($OutZip, "Create")
try {
  Get-ChildItem -Path $src -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($src.Length + 1).Replace("\", "/")
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $zip,
      $_.FullName,
      $relative,
      [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
  }
} finally {
  $zip.Dispose()
}

$read = [System.IO.Compression.ZipFile]::OpenRead($OutZip)
try {
  $entries = @($read.Entries | ForEach-Object { $_.FullName })
} finally {
  $read.Dispose()
}

$onDisk = (Get-ChildItem -Path $src -Recurse -File).Count
$badPaths = @($entries | Where-Object { $_ -like "*\*" })
$size = (Get-Item $OutZip).Length

Write-Host ""
Write-Host "Created: $OutZip"
Write-Host "Files: $($entries.Count) (on disk: $onDisk)"
Write-Host "Size: $([math]::Round($size / 1KB, 1)) KB"
Write-Host "Backslash paths: $($badPaths.Count) (must be 0)"

if ($entries.Count -ne $onDisk) {
  throw "Zip file count does not match dist"
}
if ($badPaths.Count -ne 0) {
  throw "Zip contains backslash paths. Cloudflare Pages will extract them incorrectly."
}

Write-Host "Ready to upload to Cloudflare Pages" -ForegroundColor Green
