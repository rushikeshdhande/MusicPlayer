Create fresh apk development
npx expo run:android


Uninstall apk
adb uninstall com.netease.cloudmusic
Success
 
 
  
Recreate apk
npx expo prebuild --clean
npx expo run:android


    $out="ALL-CODE.txt"; if(Test-Path $out){Remove-Item $out -Force}; $all=@(); @("app.json","package.json","index.js","App.tsx","babel.config.js","metro.config.js","eas.json","tsconfig.json")|%{if(Test-Path $_){$all+=(Resolve-Path $_).Path}}; $all+=(Get-ChildItem -Path src -Recurse -File -Include *.ts,*.tsx,*.js,*.json -ErrorAction SilentlyContinue|?{$_.Length -lt 200000}).FullName; $p=Get-ChildItem -Path patches -Recurse -File -ErrorAction SilentlyContinue; if($p){$all+=$p.FullName}; $sb=New-Object System.Text.StringBuilder; $i=0; foreach($f in $all){$i++; [void]$sb.AppendLine(""); [void]$sb.AppendLine("========== [$i/$($all.Count)] $f =========="); try{[void]$sb.AppendLine((Get-Content $f -Raw -ErrorAction Stop))}catch{[void]$sb.AppendLine("(read error)")}}; [System.IO.File]::WriteAllText((Join-Path (Get-Location) $out),$sb.ToString(),[System.Text.UTF8Encoding]::new($false)); Write-Host ""; Write-Host "DONE -> $out" -ForegroundColor Green; Write-Host "Files: $($all.Count)"; Write-Host "Size: $([math]::Round((Get-Item $out).Length/1KB,1)) KB"

 


 cd E:\Music\android
.\gradlew assembleDebug
E:\Music\android\app\build\outputs\apk\debug\app-debug.apk


cd E:\Music\android
.\gradlew assembleRelease
E:\Music\android\app\build\outputs\apk\release\app-release.apk




https://github.com/rushikeshdhande/Portfolio/blob/main/music/catalog.json

adb shell am start -a android.intent.action.VIEW -d "https://music-rushi.vercel.app/in/song/zaroorat-se-zyada/1762679286"


cd E:\Music\android
.\gradlew :app:compileDebugKotlin
cd E:\Music\android
.\gradlew :app:compileReleaseKotlin



    git status
 git add .
  git commit -m "Fix Android music widget receiver"
 git push




adb shell am start -a android.intent.action.VIEW -d "exp+local-music-video-player://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081" -n com.netease.cloudmusic/.MainActivity