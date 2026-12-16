# 一鍵安全設定 Cloudflare Worker 伺服器端密鑰（GEMINI_API_KEY 與選填團隊暗號）
# 金鑰僅從本機直接加密上傳至 Cloudflare，不會寫入 Git 或前端程式碼。
$ErrorActionPreference = "Stop"
$env:PATH = "C:\Program Files\nodejs;C:\Users\User\AppData\Roaming\npm;" + $env:PATH

Write-Host "=== 設定理賠攻防助手中繼伺服器密鑰 ===" -ForegroundColor Cyan
$geminiKey = Read-Host "請貼上您的 Gemini API Key (AIzaSy...)"
if ([string]::IsNullOrWhiteSpace($geminiKey)) {
  Write-Host "未輸入金鑰，已取消。" -ForegroundColor Yellow
  exit 1
}

$passcode = Read-Host "選填：若要設定團隊存取暗號請輸入（直接按 Enter 代表不設暗號）"

$tmpSecret = Join-Path $env:TEMP "claim-proxy-secrets-$(Get-Random).json"
$obj = @{ GEMINI_API_KEY = $geminiKey.Trim() }
if (-not [string]::IsNullOrWhiteSpace($passcode)) {
  $obj["TEAM_ACCESS_PASSCODE"] = $passcode.Trim()
}

try {
  $obj | ConvertTo-Json | Set-Content -Path $tmpSecret -Encoding UTF8
  Set-Location "d:\理賠談判\proxy"
  Write-Host "正在加密上傳密鑰並更新 Cloudflare Worker..." -ForegroundColor Cyan
  & "C:\Users\User\AppData\Roaming\npm\cf.cmd" deploy --secrets-file $tmpSecret
  Write-Host "完成！所有同事現在打開網址即可免輸入 API Key 直接使用！" -ForegroundColor Green
} finally {
  if (Test-Path $tmpSecret) {
    Remove-Item -Force $tmpSecret
  }
}
