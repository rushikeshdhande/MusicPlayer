# fix-ts-errors-v2.ps1 — run from E:\Music\mobile
$ErrorActionPreference = "Continue"
Set-Location "E:\Music\mobile"

Write-Host "=== Step 0: Backups ===" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path ".ts-fix-backups" | Out-Null
$files = @(
  "src/components/Album.tsx",
  "src/components/AlbumDetails.tsx",
  "src/components/Fullscreen.tsx",
  "src/components/Home.tsx",
  "src/components/Library.tsx"
)
foreach ($f in $files) {
  if (Test-Path $f) {
    Copy-Item $f ".ts-fix-backups/$(Split-Path $f -Leaf).bak" -Force
    Write-Host "  backed up $f"
  } else {
    Write-Host "  MISSING: $f" -ForegroundColor Yellow
  }
}

Write-Host "`n=== Step 1: Radio module inspection (MANUAL) ===" -ForegroundColor Cyan
foreach ($rf in @("services/radio/radioPlayer.ts","services/radio/radioApi.ts")) {
  Write-Host "--- $rf exports ---"
  if (Test-Path $rf) {
    Select-String -Path $rf -Pattern "^\s*export" | ForEach-Object { "  " + $_.Line.Trim() }
  } else {
    Write-Host "  (file not found)" -ForegroundColor Yellow
  }
}

Write-Host "--- searching src/ for the missing symbols ---"
$symbols = @(
  "toggleRadioPlayback","pauseRadio","radioSubtitle","radioStationToSong",
  "startRadioStation","RadioStation","getHindiRadio","getBollywoodRadio","searchRadio"
)
foreach ($s in $symbols) {
  Write-Host ("  " + $s + " :")
  $hits = Get-ChildItem -Path "src","services" -Recurse -Include *.ts,*.tsx -File -ErrorAction SilentlyContinue |
          Select-String -Pattern ("export .*\b" + $s + "\b") -ErrorAction SilentlyContinue
  if ($hits) {
    $hits | Select-Object -First 3 | ForEach-Object {
      "    " + $_.Path + ":" + $_.LineNumber + "  " + $_.Line.Trim()
    }
  } else {
    Write-Host "    (not found)" -ForegroundColor Yellow
  }
}

Write-Host "`n=== Step 2: AudioTags albumArtist (idempotent) ===" -ForegroundColor Cyan
$tagsHit = Get-ChildItem -Path "src","services" -Recurse -Include *.ts,*.tsx -File -ErrorAction SilentlyContinue |
           Select-String -Pattern "interface AudioTags|type AudioTags" -ErrorAction SilentlyContinue |
           Select-Object -First 1
if ($tagsHit) {
  $tf = $tagsHit.Path
  $content = Get-Content $tf -Raw
  if ($content -match 'albumArtist\s*\??\s*:') {
    Write-Host "  albumArtist already present in $tf"
  } else {
    # Insert albumArtist after the artist line — single-quoted replacement, no backtick escapes
    $pattern     = '(?m)^(\s*)(artist\s*\??\s*:[^;]+;?)\s*$'
    $replacement = '$1$2' + "`n" + '$1albumArtist?: string;'
    $new = [regex]::Replace($content, $pattern, $replacement, 1)
    Set-Content -Path $tf -Value $new -NoNewline
    Write-Host "  Inserted albumArtist?: string; in $tf"
  }
} else {
  Write-Host "  WARNING: AudioTags not found — add manually" -ForegroundColor Yellow
}

Write-Host "`n=== Step 3: PlayerState isBuffering (idempotent) ===" -ForegroundColor Cyan
$psHit = Get-ChildItem -Path "src","stores" -Recurse -Include *.ts,*.tsx -File -ErrorAction SilentlyContinue |
         Select-String -Pattern "interface PlayerState|type PlayerState" -ErrorAction SilentlyContinue |
         Select-Object -First 1
if ($psHit) {
  $pf = $psHit.Path
  $content = Get-Content $pf -Raw
  if ($content -match 'isBuffering\s*\??\s*:') {
    Write-Host "  isBuffering already present in $pf"
  } else {
    # Avoid backtick-$ entirely: use [regex]::Replace with explicit strings
    $pattern     = '(?m)^(\s*)interface\s+PlayerState\s*\{'
    $replacement = '$1interface PlayerState {' + "`n" + '$1  isBuffering: boolean;'
    $new = [regex]::Replace($content, $pattern, $replacement, 1)
    Set-Content -Path $pf -Value $new -NoNewline
    Write-Host "  Added 'isBuffering: boolean;' to PlayerState in $pf"
  }
  Write-Host "  >> Also add: isBuffering: false (initial) + setter + call from status handler."
} else {
  Write-Host "  WARNING: PlayerState not found — add manually" -ForegroundColor Yellow
}

Write-Host "`n=== Step 4: resolveArtistName (MANUAL) ===" -ForegroundColor Cyan
$rh = Get-ChildItem -Path "src","services","utils" -Recurse -Include *.ts,*.tsx -File -ErrorAction SilentlyContinue |
      Select-String -Pattern "function resolveArtistName|resolveArtistName\s*=" -ErrorAction SilentlyContinue |
      Select-Object -First 1
if ($rh) { Write-Host ("  Defined in: " + $rh.Path) }
else     { Write-Host "  (not found)" -ForegroundColor Yellow }
Write-Host "  Convert array-style callers (Album.tsx ~826, Library.tsx ~519) to:"
Write-Host "    resolveArtistName({ taggedAlbumArtist: x, catalogAlbumArtist: y })"

Write-Host "`n=== Step 5: Type-check ===" -ForegroundColor Cyan
npx tsc --noEmit
if ($LASTEXITCODE -eq 0) {
  Write-Host "TypeScript clean" -ForegroundColor Green
} else {
  Write-Host "Remaining errors above (radio ones need manual fix)." -ForegroundColor Yellow
}