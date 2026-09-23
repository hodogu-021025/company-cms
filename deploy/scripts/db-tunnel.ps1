# 개발 PC 에서 운영 DB(DB VM 의 MySQL)에 붙는 SSH 터널. DB VM 은 사설망에만 열려 있어 웹 VM 을 거쳐 들어간다.
#   localhost:3307  →  (웹 VM)  →  <DB VM 사설 IP>:3306
# application-local.yml 의 url 이 jdbc:mysql://localhost:3307/company_cms 로 되어 있으므로 백엔드를 띄우기 전에 켜져 있어야 한다.
# 끊기면 10초 뒤 다시 잇는다. 로그온 시 자동으로 켜지도록 Windows 예약 작업 "company-cms-db-tunnel" 로 등록해 둔다:
#   schtasks /create /tn company-cms-db-tunnel /sc onlogon /rl limited /f /tr "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\Users\홍동국\company-cms\deploy\scripts\db-tunnel.ps1"
# 직접 켤 때: powershell -File deploy/scripts/db-tunnel.ps1   (Ctrl-C 로 종료)
param([string]$DbIp = "10.0.0.236", [int]$LocalPort = 3307)
$key = Join-Path $HOME ".ssh\company-cms-oracle"
$ssh = "C:\Windows\System32\OpenSSH\ssh.exe"
while ($true) {
  & $ssh -N -i $key -o BatchMode=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 `
    -L "${LocalPort}:${DbIp}:3306" ubuntu@168.138.43.184
  Start-Sleep -Seconds 10
}
