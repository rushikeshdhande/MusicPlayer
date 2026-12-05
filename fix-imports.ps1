# fix-imports.ps1  — import-only rewrite, no file moves
# Run:  cd E:\Music\mobile ; powershell -ExecutionPolicy Bypass -File .\fix-imports.ps1

$ErrorActionPreference = 'Stop'
$root    = Get-Location
$srcRoot = Join-Path $root 'src'

# ---------------------------------------------------------------
# Old module path (relative to src/, no ext) -> New module path
# ---------------------------------------------------------------
$moves = @{
  'components/Account'            = 'components/pages/Library/settings/Account'
  'components/Settings'           = 'components/pages/Library/settings/Settings'
  'components/Album'              = 'components/pages/Library/Album'
  'components/AlbumDetails'       = 'components/pages/Library/AlbumDetails'
  'components/Artist'             = 'components/pages/Library/Artist'
  'components/ArtistDetails'      = 'components/pages/Library/ArtistDetails'
  'components/FavouriteSongs'     = 'components/pages/Library/FavouriteSongs'
  'components/Library'            = 'components/pages/Library/Library'
  'components/LibraryPageHeaders' = 'components/pages/Library/LibraryPageHeaders'
  'components/Playlist'           = 'components/pages/Library/Playlist'
  'components/PlaylistDetails'    = 'components/pages/Library/PlaylistDetails'
  'components/Song'               = 'components/pages/Library/Song'
  'components/Video'              = 'components/pages/Library/Video'
  'components/VideoPlayerHost'    = 'components/pages/Library/VideoPlayerHost'
  'components/Home'               = 'components/pages/Home/Home'
  'components/ReplayScreen'       = 'components/pages/Home/ReplayScreen'
  'components/YourEssentials'     = 'components/pages/Home/YourEssentials'
  'components/NewScreen'          = 'components/pages/New/NewScreen'
  'components/Fullscreen'         = 'components/pages/Player/Fullscreen'
  'components/MiniPlayer'         = 'components/pages/Player/MiniPlayer'
  'components/Queue'              = 'components/pages/Player/Queue'
  'components/SleepTimer'         = 'components/pages/Player/SleepTimer'
  'components/SparkleOverlay'     = 'components/pages/Player/SparkleOverlay'
  'components/RadioExpanded'      = 'components/pages/Redio/RadioExpanded'
  'components/RadioScreen'        = 'components/pages/Redio/RadioScreen'
  'components/SearchScreen'       = 'components/pages/Search/SearchScreen'
}

# basename lookup (for bare './Account' style imports)
$byBase = @{}
foreach ($k in $moves.Keys) { $byBase[(Split-Path $k -Leaf)] = $moves[$k] }

# ---------------------------------------------------------------
# Resolve a module name to an actual file, probing extensions
# ---------------------------------------------------------------
function Resolve-ModuleFile([string]$modulePathNoExt) {
  $abs = Join-Path $srcRoot ($modulePathNoExt -replace '/', '\')
  foreach ($e in '.tsx','.ts','.jsx','.js') {
    if (Test-Path ($abs + $e)) { return ($abs + $e) }
  }
  foreach ($e in 'index.tsx','index.ts','index.jsx','index.js') {
    $idx = Join-Path $abs $e
    if (Test-Path $idx) { return $idx }
  }
  return $null
}

# ---------------------------------------------------------------
# Rewrite every import/require specifier in one file
# ---------------------------------------------------------------
$specPattern = '(?<=from\s+[''"])([^''"]+)(?=[''"])|(?<=require\([''"])([^''"]+)(?=[''"]\))'

function Rewrite-File([System.IO.FileInfo]$file) {
  $text = Get-Content -Raw -LiteralPath $file.FullName
  $orig = $text
  $fileDir = $file.DirectoryName

  $text = [regex]::Replace($text, $specPattern, {
    param($m)
    $spec = if ($m.Groups[1].Success) { $m.Groups[1].Value } else { $m.Groups[2].Value }

    # skip non-relative, non-alias specs (npm packages, css, assets)
    if ($spec -notmatch '^(\.{1,2}/|@/|src/)') { return $spec }
    # skip asset/static imports
    if ($spec -match '\.(png|jpg|jpeg|gif|svg|mp4|mp3|otf|ttf|woff2?|json|css)$') { return $spec }

    # normalize
    $clean = $spec -replace '^(\.\.?/)+','' -replace '^@/','' -replace '^src/',''
    $base  = [System.IO.Path]::GetFileNameWithoutExtension($clean)

    # figure out the intended target module path
    $targetModule = $null
    if ($moves.ContainsKey($clean)) {
      $targetModule = $moves[$clean]
    } elseif ($byBase.ContainsKey($base)) {
      $targetModule = $byBase[$base]
    } else {
      # not in move table — leave untouched (core/, hooks/, etc. didn't move)
      return $spec
    }

    $targetFile = Resolve-ModuleFile $targetModule
    if (-not $targetFile) {
      Write-Warning "Target not found for '$spec' -> '$targetModule' in $($file.FullName)"
      return $spec
    }

    # compute new relative path from THIS file's dir to target (keep file inside src or outside)
    $rel = [System.IO.Path]::GetRelativePath($fileDir, $targetFile)
    $rel = ($rel -replace '\\','/') -replace '\.(tsx?|jsx?)$',''
    if (-not $rel.StartsWith('.')) { $rel = './' + $rel }
    return $rel
  })

  if ($text -ne $orig) {
    Set-Content -LiteralPath $file.FullName -Value $text -NoNewline
    Write-Host "fixed  $($file.FullName)" -ForegroundColor Green
    return $true
  }
  return $false
}

# ---------------------------------------------------------------
# Run across all source files
# ---------------------------------------------------------------
$targets = @()
$targets += Get-ChildItem -Path $srcRoot -Recurse -File -Include *.ts,*.tsx,*.js,*.jsx
foreach ($p in @('App.tsx','index.js')) {
  $f = Join-Path $root $p
  if (Test-Path $f) { $targets += Get-Item $f }
}
$targets = $targets | Where-Object { $_.FullName -notmatch '\\node_modules\\|\\dist\\|\\.expo\\' }

$count = 0
foreach ($f in $targets) { if (Rewrite-File $f) { $count++ } }

Write-Host "`nDone. $count file(s) rewritten." -ForegroundColor Cyan
Write-Host "Next: npx tsc --noEmit" -ForegroundColor Yellow