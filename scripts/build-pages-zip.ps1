param(
  [string]$OutZip = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root "dist"

if (-not (Test-Path $src)) {
  throw "ไม่พบโฟลเดอร์ dist — กรุณารัน 'npm run build' ก่อน"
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
Write-Host "สร้างไฟล์: $OutZip"
Write-Host "จำนวนไฟล์: $($entries.Count) (บนดิสก์: $onDisk)"
Write-Host "ขนาด: $([math]::Round($size / 1KB, 1)) KB"
Write-Host "path ที่ใช้ backslash: $($badPaths.Count) (ต้องเป็น 0)"

if ($entries.Count -ne $onDisk) {
  throw "จำนวนไฟล์ใน zip ไม่ตรงกับ dist"
}
if ($badPaths.Count -ne 0) {
  throw "พบ path ที่ใช้ backslash — Cloudflare Pages จะแตกไฟล์ผิด"
}

Write-Host "พร้อมอัปโหลดขึ้น Cloudflare Pages" -ForegroundColor Green
