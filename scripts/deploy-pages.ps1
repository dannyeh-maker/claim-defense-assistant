# 一鍵重建並部署至 GitHub Pages（gh-pages 分支）
# 若有部署團隊中繼端點，可先設定環境變數再執行本腳本：
#   $env:NEXT_PUBLIC_PROXY_ENDPOINT = "https://your-worker.workers.dev"
$ErrorActionPreference = "Stop"
$env:PATH = "C:\Program Files\nodejs;" + $env:PATH
$env:NEXT_PUBLIC_BASE_PATH = "/claim-defense-assistant"

if ($env:NEXT_PUBLIC_PROXY_ENDPOINT) {
  Write-Host "偵測到團隊中繼端點：$($env:NEXT_PUBLIC_PROXY_ENDPOINT)（同事將免輸入 API Key）" -ForegroundColor Green
}

Write-Host "1/3 正在建置靜態網頁..." -ForegroundColor Cyan
& "C:\Program Files\nodejs\npm.cmd" run build

Write-Host "2/3 正在準備 gh-pages 部署檔案..." -ForegroundColor Cyan
New-Item -ItemType File -Path "out\.nojekyll" -Force | Out-Null
$tmpDir = Join-Path $env:TEMP "gh-pages-claim-defense"
if (Test-Path $tmpDir) { Remove-Item -Recurse -Force $tmpDir }
Copy-Item -Recurse -Force "out" $tmpDir

Write-Host "3/3 正在推送至 GitHub Pages..." -ForegroundColor Cyan
Push-Location $tmpDir
git init -b gh-pages | Out-Null
git config user.name "dannyeh-maker"
git config user.email "dannyeh-maker@users.noreply.github.com"
git add .
git commit -m "Update GitHub Pages build ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))" | Out-Null
git remote add origin "https://github.com/dannyeh-maker/claim-defense-assistant.git"
git push -f origin gh-pages
Pop-Location
Remove-Item -Recurse -Force $tmpDir

Write-Host "完成！約 1 分鐘內更新於：https://dannyeh-maker.github.io/claim-defense-assistant/" -ForegroundColor Green
