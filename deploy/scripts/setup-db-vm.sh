#!/usr/bin/env bash
# DB 전용 VM 준비 (PC 에서 실행). 웹 VM 을 점프 호스트로 거쳐 DB VM 에 들어가
#   1) Docker 설치  2) 사설망에서 3306 을 여는 방화벽 규칙  3) deploy/db/ 를 ~/company-cms-db/ 로 복사
#   4) 비밀번호를 만들어 .env 작성 (웹 VM .env 의 S3_* 는 그대로 가져온다)  5) MySQL 기동  6) 매일 04:10 백업 cron
# 사용: bash deploy/scripts/setup-db-vm.sh <DB VM 사설 IP>
# 전제: DB VM 은 웹 VM 과 같은 서브넷, 공인 IP 없음, 같은 SSH 키(~/.ssh/company-cms-oracle) 등록.
#       서브넷 보안 목록에 "10.0.0.0/24 → TCP 3306" 수신 규칙이 있어야 한다 (README 참고).
set -euo pipefail
DB_IP="${1:?DB VM 사설 IP 를 주세요 (예: 10.0.0.236)}"
WEB="ubuntu@168.138.43.184"
KEY="$HOME/.ssh/company-cms-oracle"
DB="ubuntu@$DB_IP"
here="$(cd "$(dirname "$0")/.." && pwd)"

# 점프 호스트(웹 VM)에도 같은 키를 써야 하므로 -J 대신 ProxyCommand 로 키를 넘긴다
JUMP="ssh -i $KEY -o BatchMode=yes -W %h:%p $WEB"
ssh_db() { ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new -i "$KEY" -o ProxyCommand="$JUMP" "$DB" "$@"; }

echo "▸ DB VM 접속 확인"
ssh_db 'echo "  $(hostname) $(nproc)코어 $(free -m | awk "NR==2{print \$2}")MB"'

echo "▸ Docker 설치 (있으면 건너뜀)"
ssh_db 'command -v docker >/dev/null || (curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker ubuntu)'

echo "▸ 방화벽: 사설망에서 3306 허용 (Oracle Ubuntu 이미지는 기본으로 22 외 전부 막는다)"
ssh_db 'sudo iptables -C INPUT -p tcp -s 10.0.0.0/24 --dport 3306 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 5 -p tcp -s 10.0.0.0/24 --dport 3306 -j ACCEPT; sudo netfilter-persistent save >/dev/null 2>&1 || sudo sh -c "iptables-save > /etc/iptables/rules.v4"'

echo "▸ 파일 복사"
ssh_db 'mkdir -p ~/company-cms-db/backups'
scp -o BatchMode=yes -i "$KEY" -o ProxyCommand="$JUMP" "$here/db/docker-compose.yml" "$here/db/my.cnf" "$here/db/backup.sh" "$DB:~/company-cms-db/"
ssh_db 'chmod +x ~/company-cms-db/backup.sh'

echo "▸ .env 작성 (비밀번호 생성, S3 값은 웹 VM 에서 가져옴)"
s3=$(ssh -o BatchMode=yes -i "$KEY" "$WEB" 'grep -E "^S3_(ENDPOINT|REGION|BUCKET|ACCESS_KEY|SECRET_KEY)=" ~/company-cms/.env')
ssh_db "test -f ~/company-cms-db/.env || { umask 077; { echo \"MYSQL_ROOT_PASSWORD=\$(openssl rand -base64 36 | tr -d '/+=' | cut -c1-40)\"; echo \"MYSQL_PASSWORD=\$(openssl rand -base64 36 | tr -d '/+=' | cut -c1-40)\"; cat; } > ~/company-cms-db/.env; }" <<< "$s3"

echo "▸ MySQL 기동"
ssh_db 'cd ~/company-cms-db && sg docker -c "docker compose up -d" && for i in $(seq 1 30); do sg docker -c "docker compose ps --format {{.Health}} mysql" | grep -q healthy && break; sleep 4; done; sg docker -c "docker compose ps"'

echo "▸ 백업 cron (매일 04:10)"
ssh_db '( crontab -l 2>/dev/null | grep -v company-cms-db/backup.sh; echo "10 4 * * * cd ~/company-cms-db && ./backup.sh >> backups/backup.log 2>&1" ) | crontab -'

echo
echo "✓ DB VM 준비 끝. 다음: bash deploy/scripts/migrate-db.sh $DB_IP  (Aiven → 새 MySQL 로 데이터 이전 + 웹 VM 전환)"
