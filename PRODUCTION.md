cd E:\AppleLocal\apple

npx expo prebuild --platform android
eas login
npm install
npx expo prebuild --platform android

eas build -p android --profile production

Update pass
npx tsc --noEmit
npx expo-doctor
npx eas-cli@latest update --channel production --platform android --message "App update"
1.0.6
npx eas-cli@latest update --channel production --platform android --message "Song Delete notification Update Remove Home Section Music video section better performance "

Get all folder structure
function t($p,$i=''){Get-ChildItem $p -Force|?{$_.Name -notin @('node_modules','.git','android','.expo')}|%{Write-Host "$i$($_.Name)";if($_.PSIsContainer){t $_.FullName "$i "}}};t .

expo.version → 1.0.5 → 1.0.6

android.versionCode → 7 → 8

ios.buildNumber → "5" → "6"

adb shell cmd package query-activities --brief -a android.intent.action.VIEW -d "https://music-rushi.vercel.app/in/music-video/majboor/1761300000000"

adb shell am start -W -a android.intent.action.VIEW -d "https://music-rushi.vercel.app/in/music-video/majboor/1761300000000"

https://github.com/rushikeshdhande/Portfolio/edit/main/music/catalog.json



npx expo start --dev-client --scheme expo-dev-launcher



cd E:\Music\mobile

$exclude = 'node_modules|\.git|\.expo|android|ios|dist|build|backup'
$extensions = '.js','.jsx','.ts','.tsx','.json','.css','.html','.cjs','.mjs','.xml','.md','.txt','.gradle','.properties'

$output = [System.IO.StreamWriter]::new("$PWD\ALL-CODE.txt", $false, [System.Text.Encoding]::UTF8)

try {
    Get-ChildItem -Path . -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object {
        $_.FullName -notmatch "[\\/](?:$exclude)[\\/]" -and
        $_.FullName -notmatch 'ALL-CODE\.txt$' -and
        $extensions -contains $_.Extension.ToLower()
    } |
    ForEach-Object {
        $relative = $_.FullName.Substring($PWD.Path.Length + 1)
        $output.WriteLine("`n========== $relative ==========")

        try {
            $content = [System.IO.File]::ReadAllText($_.FullName)
            $output.WriteLine($content)
        } catch {
            $output.WriteLine("[Could not read file]")
        }
    }
}
finally {
    $output.Dispose()
}

Write-Host "`nDONE: ALL-CODE.txt created successfully"