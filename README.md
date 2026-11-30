# Music App — Development & Build Commands

A consolidated command reference for the Expo / React Native Android music app.

> **Check paths before running commands.** These notes include both `E:\Music\mobile` (Expo project) and `E:\Music\android` (native Android/Gradle project). Use the folder that actually exists in your setup.

## 1. Start the Expo development server

From the Expo project directory:

```powershell
cd E:\Music\mobile
npx expo start --dev-client
```

To start using the development-client launcher scheme (if configured in the project):

```powershell
npx expo start --dev-client --scheme expo-dev-launcher
```

## 2. Create / rebuild the Android development app

```powershell
cd E:\Music\mobile
npx expo run:android
```

If native Android files need to be regenerated from Expo config (this deletes and recreates generated native project files; back up any custom native changes first):

```powershell
cd E:\Music\mobile
npx expo prebuild --clean --platform android
npx expo run:android
```

## 3. Uninstall an existing Android app

```powershell
adb uninstall com.netease.cloudmusic
```

## 4. Build APKs with Gradle

Run these from the native Android project directory (adjust the path if your Android folder is inside `mobile`):

```powershell
cd E:\Music\android
.\gradlew assembleDebug
```

Debug APK output (for the standalone native project path shown above):

```text
E:\Music\android\app\build\outputs\apk\debug\app-debug.apk
```

Release build:

```powershell
cd E:\Music\android
.\gradlew assembleRelease
```

Release APK output:

```text
E:\Music\android\app\build\outputs\apk\release\app-release.apk
```

## 5. Compile Kotlin tasks

```powershell
cd E:\Music\android
.\gradlew :app:compileDebugKotlin
.\gradlew :app:compileReleaseKotlin
```

## 6. Open app links / deep links with ADB

Open a song URL:

```powershell
adb shell am start -a android.intent.action.VIEW -d "https://music-rushi.vercel.app/in/song/zaroorat-se-zyada/1762679286"
```

Open a music-video URL:

```powershell
adb shell am start -W -a android.intent.action.VIEW -d "https://music-rushi.vercel.app/in/music-video/majboor/1761300000000"
```

Check which activities can handle a music-video link:

```powershell
adb shell cmd package query-activities --brief -a android.intent.action.VIEW -d "https://music-rushi.vercel.app/in/music-video/majboor/1761300000000"
```

Open the Expo development-client URI (only if the URI and app package/activity are configured as shown):

```powershell
adb shell am start -a android.intent.action.VIEW -d "exp+local-music-video-player://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081" -n com.netease.cloudmusic/.MainActivity
```

## 7. EAS production build

From the Expo project directory:

```powershell
cd E:\Music\mobile
npm install
eas login
npx expo prebuild --platform android
eas build -p android --profile production
```

## 8. EAS Update (OTA)

Check TypeScript and Expo diagnostics first:

```powershell
cd E:\Music\mobile
npx tsc --noEmit
npx expo-doctor
```

Publish an Android production-channel update:

```powershell
npx eas-cli@latest update --channel production --platform android --message "App update"
```

Example update message:

```powershell
npx eas-cli@latest update --channel production --platform android --message "Song delete notification update; home section removal; music-video section performance improvement"
```

> OTA updates cannot replace native-code changes. If native dependencies, native configuration, or the Android binary itself changed, build a new APK/AAB instead.

## 9. Version numbers

Example version update:

- Expo app version: `1.0.5` → `1.0.6`
- Android version code: `7` → `8`
- iOS build number: `5` → `6`

Update these in the appropriate app configuration / native configuration for your project.

## 10. Catalog links

GitHub catalog file:

- https://github.com/rushikeshdhande/Portfolio/blob/main/music/catalog.json

Edit catalog:

- https://github.com/rushikeshdhande/Portfolio/edit/main/music/catalog.json

## 11. Git workflow

```powershell
git status
git add .
git commit -m "Fix Android music widget receiver"
git push
```

## 12. Print folder structure (PowerShell)

Run from the project root. This excludes common large/generated directories:

```powershell
function Show-Tree($p, $indent = '') {
  Get-ChildItem $p -Force | Where-Object { $_.Name -notin @('node_modules', '.git', 'android', '.expo') } | ForEach-Object {
    Write-Host "$indent$($_.Name)"
    if ($_.PSIsContainer) { Show-Tree $_.FullName "$indent  " }
  }
}
Show-Tree .
```

## 13. Export project source into one text file

Run from the Expo project root. This creates `ALL-CODE.txt` and skips generated / dependency folders:

```powershell
cd E:\Music\mobile
$exclude = 'node_modules|\.git|\.expo|android|ios|dist|build|backup'
$extensions = '.js','.jsx','.ts','.tsx','.json','.css','.html','.cjs','.mjs','.xml','.md','.txt','.gradle','.properties'
$output = [System.IO.StreamWriter]::new("$PWD\ALL-CODE.txt", $false, [System.Text.Encoding]::UTF8)
try {
  Get-ChildItem -Path . -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object {
      $_.FullName -notmatch "[\\/]($exclude)[\\/]" -and
      $_.FullName -notmatch 'ALL-CODE\.txt$' -and
      $extensions -contains $_.Extension.ToLower()
    } |
    ForEach-Object {
      $relative = $_.FullName.Substring($PWD.Path.Length + 1)
      $output.WriteLine("`n========== $relative ==========")
      try { $output.WriteLine([System.IO.File]::ReadAllText($_.FullName)) }
      catch { $output.WriteLine('[Could not read file]') }
    }
}
finally { $output.Dispose() }
Write-Host "`nDONE: ALL-CODE.txt created successfully"
```

## 14. Export selected project files to a combined text file

This is a compact alternative that collects common root config files, `src` files and patch files:

```powershell
$out = 'ALL-CODE.txt'
if (Test-Path $out) { Remove-Item $out -Force }
$all = @()
@('app.json','package.json','index.js','App.tsx','babel.config.js','metro.config.js','eas.json','tsconfig.json') | ForEach-Object {
  if (Test-Path $_) { $all += (Resolve-Path $_).Path }
}
$all += (Get-ChildItem -Path src -Recurse -File -Include *.ts,*.tsx,*.js,*.json -ErrorAction SilentlyContinue | Where-Object { $_.Length -lt 200000 }).FullName
$patches = Get-ChildItem -Path patches -Recurse -File -ErrorAction SilentlyContinue
if ($patches) { $all += $patches.FullName }
$sb = New-Object System.Text.StringBuilder
$i = 0
foreach ($f in $all) {
  $i++
  [void]$sb.AppendLine("`n========== [$i/$($all.Count)] $f ==========")
  try { [void]$sb.AppendLine((Get-Content $f -Raw -ErrorAction Stop)) }
  catch { [void]$sb.AppendLine('(read error)') }
}
[System.IO.File]::WriteAllText((Join-Path (Get-Location) $out), $sb.ToString(), [System.Text.UTF8Encoding]::new($false))
Write-Host "DONE -> $out" -ForegroundColor Green
Write-Host "Files: $($all.Count)"
Write-Host "Size: $([math]::Round((Get-Item $out).Length/1KB,1)) KB"
```

## 15. Useful checks

```powershell
adb devices
npx expo-doctor
npx tsc --noEmit
```
