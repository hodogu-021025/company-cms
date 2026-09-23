# 개발 PC 에서 운영 DB(DB VM 의 MySQL)에 붙는 SSH 터널. DB VM 은 공인 IP 가 없어 웹 VM 을 거쳐 들어간다.
#   localhost:3307  →  (웹 VM)  →  <DB VM 사설 IP>:3306
# 켜 둔 채로 백엔드를 띄우면 application-local.yml 의 url 이 jdbc:mysql://localhost:3307/company_cms 로 붙는다.
# 사용: powershell -File deploy/scripts/db-tunnel.ps1 -DbIp 10.0.0.50   (창을 닫으면 터널도 끊긴다)
param([Parameter(Mandatory = $true)][string]$DbIp, [int]$LocalPort = 3307)
$key = Join-Path $HOME ".ssh\company-cms-oracle"
Write-Host "터널: localhost:$LocalPort -> $DbIp:3306 (웹 VM 경유). Ctrl-C 로 종료"
& ssh -N -i $key -o ServerAliveInterval=30 -L "${LocalPort}:${DbIp}:3306" ubuntu@168.138.43.184
