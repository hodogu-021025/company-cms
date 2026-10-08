# 개발 PC 에서 운영 DB(DB VM 의 MySQL)에 붙는 SSH 터널. DB VM 은 사설망에만 열려 있어 웹 VM 을 거쳐 들어간다.
#   localhost:3307  →  (웹 VM)  →  <DB VM 사설 IP>:3306
# application-local.yml 의 url 이 jdbc:mysql://localhost:3307/company_cms 로 되어 있으므로 백엔드를 띄우기 전에 켜져 있어야 한다.
#
# 기본 동작(예약 작업용): 3307 이 이미 열려 있으면 아무것도 하지 않고, 아니면 ssh 를 창 없이 따로 띄우고 바로 끝난다.
#   예약 작업 "company-cms-db-tunnel" 이 로그온 때와 5분마다 이 스크립트를 wscript(db-tunnel-hidden.vbs)로 조용히 실행하므로,
#   끊겨도 5분 안에 다시 이어진다. 오래 도는 작업이 아니라 Windows 가 작업을 끊어 버릴 일도, 콘솔 창이 뜰 일도 없다.
#   등록(PowerShell, <저장소 경로> 는 이 저장소를 받은 폴더):
#     $a = New-ScheduledTaskAction -Execute wscript.exe -Argument "//B ""<저장소 경로>\deploy\scripts\db-tunnel-hidden.vbs"""
#     $t = @((New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"), (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)))
#     $s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -MultipleInstances IgnoreNew
#     Register-ScheduledTask -TaskName company-cms-db-tunnel -Action $a -Trigger $t -Settings $s -Force
# 직접 창에서 켜 둘 때: powershell -File deploy/scripts/db-tunnel.ps1 -Foreground   (끊기면 10초 뒤 재접속, Ctrl-C 로 종료)
# 서버 접속 정보는 deploy-oracle.sh 위저드가 남긴 deploy/.oracle-wizard.env 에서 읽는다 (SERVER_IP, SSH_USER).
# DB VM 사설 IP 는 -DbIp 로 주거나 같은 파일에 DB_IP=... 한 줄을 적어 둔다. 저장소에는 서버 주소를 박아 두지 않는다.
param([string]$DbIp = "", [int]$LocalPort = 3307, [switch]$Foreground)
$wizardEnv = Join-Path $PSScriptRoot "..\.oracle-wizard.env"
$cfg = @{}
if (Test-Path $wizardEnv) {
  Get-Content $wizardEnv | ForEach-Object { if ($_ -match '^([A-Z_]+)=(.*)$') { $cfg[$matches[1]] = $matches[2].Trim() } }
}
if (-not $DbIp) { $DbIp = $cfg['DB_IP'] }
$serverIp = $cfg['SERVER_IP']
if (-not $DbIp -or -not $serverIp) {
  Write-Error "deploy/.oracle-wizard.env 에 SERVER_IP 와 DB_IP 가 있어야 합니다 (SERVER_IP 는 deploy-oracle.sh 위저드가 적고, DB_IP=<DB VM 사설 IP> 는 직접 한 줄 추가)"
  exit 1
}
$sshUser = if ($cfg['SSH_USER']) { $cfg['SSH_USER'] } else { 'ubuntu' }
$key = Join-Path $HOME ".ssh\company-cms-oracle"
$ssh = "C:\Windows\System32\OpenSSH\ssh.exe"
$sshArgs = "-N -i `"$key`" -o BatchMode=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -L ${LocalPort}:${DbIp}:3306 ${sshUser}@${serverIp}"

if ($Foreground) {
  Write-Host "터널: localhost:$LocalPort -> ${DbIp}:3306 (웹 VM 경유). Ctrl-C 로 종료"
  while ($true) {
    & $ssh $sshArgs.Split(" ")
    Start-Sleep -Seconds 10
  }
}

# 이미 열려 있으면 그대로 둔다
if (Get-NetTCPConnection -LocalPort $LocalPort -State Listen -ErrorAction SilentlyContinue) { exit 0 }
Start-Process -FilePath $ssh -ArgumentList $sshArgs -WindowStyle Hidden
