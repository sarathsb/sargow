$envFile = Join-Path $PSScriptRoot '..\apps\api\.env'
$keys = @(
  'NODE_ENV','REDIS_URL','QUEUE_ENABLED','RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET','FCM_SERVER_KEY','STORAGE_DRIVER','S3_BUCKET',
  'S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY','S3_ENDPOINT','JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET','DATABASE_URL','SMTP_HOST','SMTP_URL','OTP_PROVIDER',
  'ALLOW_FCM_STUB','ALLOW_OTP_DEBUG','ALLOW_PAYMENT_STUB'
)
if (-not (Test-Path $envFile)) {
  Write-Output 'ENV_FILE_MISSING'
  exit 0
}
$lines = Get-Content $envFile
foreach ($k in $keys) {
  $pattern = '^\s*' + [regex]::Escape($k) + '\s*='
  $match = $lines | Where-Object { $_ -match $pattern } | Select-Object -First 1
  if (-not $match) {
    Write-Output ($k + '=MISSING')
    continue
  }
  $val = ($match -split '=', 2)[1]
  if ($null -eq $val -or $val.Trim() -eq '') {
    Write-Output ($k + '=EMPTY')
  } else {
    Write-Output ($k + '=SET(len=' + $val.Trim().Length + ')')
  }
}
Write-Output '---'
try { docker --version } catch { Write-Output 'docker=MISSING' }
try { docker compose version } catch { Write-Output 'docker-compose=MISSING' }
