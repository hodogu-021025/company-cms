# 개발 PC 에서 운영 DB(DB VM 의 MySQL)에 붙는 SSH 터널. DB VM 은 사설망에만 열려 있어 웹 VM 을 거쳐 들어간다.
#   localhost:3307  →  (웹 VM)  →  <DB VM 사설 IP>:3306
# application-local.yml 의 url 이 jdbc:mysql://localhost:3307/company_cms 로 되어 있으므로 백엔드를 띄우기 전에 켜져 있어야 한다.
# 끊기면 10초 뒤 다시 잇는다. 로그온 시 자동으로 켜지도록 Windows 예약 작업 "company-cms-db-tunnel" 로 등록해 둔다 (PowerShell):
#   $a = New-ScheduledTaskAction -Execute powershell.exe -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\Users\홍동국\company-cms\deploy\scripts\db-tunnel.ps1"
#   $t = @((New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"), (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)))
#   $s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Days 3) -MultipleInstances IgnoreNew
#   Register-ScheduledTask -TaskName company-cms-db-tunnel -Action $a -Trigger $t -Settings $s -Force
#   (시간 제한 0(PT0S) 으로 등록하면 Windows 가 1분 만에 작업을 끊어 버린다. 5분마다 반복 트리거가 있어 끊겨도 곧 다시 켜진다)
# 직접 켤 때: powershell -File deploy/scripts/db-tunnel.ps1   (Ctrl-C 로 종료)
param([string]$DbIp = "10.0.0.236", [int]$LocalPort = 3307)
$key = Join-Path $HOME ".ssh\company-cms-oracle"
$ssh = "C:\Windows\System32\OpenSSH\ssh.exe"
while ($true) {
  & $ssh -N -i $key -o BatchMode=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 `
    -L "${LocalPort}:${DbIp}:3306" ubuntu@168.138.43.184
  Start-Sleep -Seconds 10
}
