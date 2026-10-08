#!/usr/bin/env bash
# Aiven MySQL → DB VM 의 MySQL 로 데이터 이전 + 웹 VM 백엔드 전환 (PC 에서 실행).
#   1) 웹 VM 에서 Aiven 을 mysqldump (TLS) 해 DB VM 으로 보내 가져온다   2) 행 수를 양쪽에서 비교
#   3) 웹 VM .env 의 DB_URL/DB_PASSWORD 를 새 MySQL 로 바꾸고 백엔드만 재기동   4) 확인
# Aiven 은 건드리지 않는다 (문제가 있으면 .env.aiven-backup 으로 되돌린다). 확인이 끝나면 Aiven 서비스는 콘솔에서 직접 삭제.
# (기록용: 이전은 2026-09 에 끝났고 .env.aiven-backup 은 2026-10-07 에 지웠다. 다시 돌릴 일은 없다)
# 사용: bash deploy/scripts/migrate-db.sh [DB VM 사설 IP]
set -euo pipefail
# 서버 접속 정보(SSH 키, 웹 VM 공인 IP, 도메인)는 deploy-oracle.sh 위저드가 남긴 deploy/.oracle-wizard.env 에서 읽는다.
# DB VM 사설 IP 는 인자로 주거나 같은 파일에 DB_IP=... 로 적어 둔다. 저장소에는 서버 주소를 박아 두지 않는다.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WIZARD_ENV="$ROOT_DIR/deploy/.oracle-wizard.env"
[[ -f "$WIZARD_ENV" ]] || { echo "먼저 deploy-oracle.sh 위저드를 한 번 완주해야 합니다 ($WIZARD_ENV 없음)"; exit 1; }
SSH_KEY=""; SSH_USER="ubuntu"; SERVER_IP=""; DOMAIN=""; DB_IP="${DB_IP:-}"
while IFS='=' read -r k v; do
  v="${v%$'\r'}"
  case "$k" in SSH_KEY|SSH_USER|SERVER_IP|DOMAIN|DB_IP) printf -v "$k" '%s' "$v" ;; esac
done < "$WIZARD_ENV"
SSH_KEY="${SSH_KEY/#\~/$HOME}"
[[ -n "$SERVER_IP" ]] || { echo "$WIZARD_ENV 에 SERVER_IP 가 없습니다"; exit 1; }
DB_IP="${1:-$DB_IP}"
[[ -n "$DB_IP" ]] || { echo "DB VM 사설 IP 를 인자로 주거나 $WIZARD_ENV 에 DB_IP=... 를 적어 두세요"; exit 1; }
WEB="$SSH_USER@$SERVER_IP"
KEY="$SSH_KEY"
DB="ubuntu@$DB_IP"
ssh_web() { ssh -o BatchMode=yes -i "$KEY" "$WEB" "$@"; }
JUMP="ssh -i $KEY -o BatchMode=yes -W %h:%p $WEB"
ssh_db()  { ssh -o BatchMode=yes -i "$KEY" -o ProxyCommand="$JUMP" "$DB" "$@"; }

echo "▸ 1/4 Aiven 덤프 → DB VM 가져오기"
# 웹 VM 의 .env 에서 Aiven 접속 정보를 읽어(화면에 찍지 않음) mysql:8.4 이미지의 mysqldump 로 뜬다
ssh_web '# .env 를 source 하지 않는다 (따옴표 없는 값에 공백·< > 가 있어 셸이 깨진다). 필요한 키만 읽는다
  v() { grep -E "^$1=" ~/company-cms/.env | tail -n1 | cut -d= -f2-; }; DB_URL=$(v DB_URL); DB_USERNAME=$(v DB_USERNAME); DB_PASSWORD=$(v DB_PASSWORD)
  host=$(echo "$DB_URL" | sed -E "s#jdbc:mysql://([^:/]+):([0-9]+)/.*#\1#"); port=$(echo "$DB_URL" | sed -E "s#jdbc:mysql://([^:/]+):([0-9]+)/.*#\2#")
  docker run --rm -e MYSQL_PWD="$DB_PASSWORD" mysql:8.4 mysqldump -h "$host" -P "$port" -u "$DB_USERNAME" --ssl-mode=REQUIRED \
    --single-transaction --routines --triggers --set-gtid-purged=OFF --column-statistics=0 company_cms' > /tmp/company_cms-aiven.sql
echo "  덤프 $(du -h /tmp/company_cms-aiven.sql | cut -f1)"
ssh_db 'cd ~/company-cms-db && set -a && . ./.env && set +a && sg docker -c "docker compose exec -T mysql mysql -uroot -p\"$MYSQL_ROOT_PASSWORD\" company_cms"' < /tmp/company_cms-aiven.sql
rm -f /tmp/company_cms-aiven.sql
echo "  가져오기 완료"

echo "▸ 2/4 행 수 비교 (Aiven vs 새 MySQL)"
ssh_web '# 위와 같이 필요한 키만 읽는다
  v() { grep -E "^$1=" ~/company-cms/.env | tail -n1 | cut -d= -f2-; }; DB_URL=$(v DB_URL); DB_USERNAME=$(v DB_USERNAME); DB_PASSWORD=$(v DB_PASSWORD)
  host=$(echo "$DB_URL" | sed -E "s#jdbc:mysql://([^:/]+):([0-9]+)/.*#\1#"); port=$(echo "$DB_URL" | sed -E "s#jdbc:mysql://([^:/]+):([0-9]+)/.*#\2#")
  docker run --rm -e MYSQL_PWD="$DB_PASSWORD" mysql:8.4 mysql -h "$host" -P "$port" -u "$DB_USERNAME" --ssl-mode=REQUIRED -N -e "SELECT COUNT(*) FROM users; SELECT COUNT(*) FROM posts; SELECT COUNT(*) FROM chat_messages; SELECT COUNT(*) FROM career_applications; SELECT MAX(version) FROM flyway_schema_history" company_cms | tr "\n" " "'; echo " ← Aiven (users posts chat_messages career_applications flyway)"
ssh_db 'cd ~/company-cms-db && set -a && . ./.env && set +a && sg docker -c "docker compose exec -T mysql mysql -uroot -p\"$MYSQL_ROOT_PASSWORD\" -N -e \"SELECT COUNT(*) FROM users; SELECT COUNT(*) FROM posts; SELECT COUNT(*) FROM chat_messages; SELECT COUNT(*) FROM career_applications; SELECT MAX(version) FROM flyway_schema_history\" company_cms" | tr "\n" " "'; echo " ← 새 MySQL"
read -r -p "  두 줄이 같으면 Enter (다르면 Ctrl-C): " _ || true

echo "▸ 3/4 웹 VM 백엔드를 새 MySQL 로 전환"
app_pw=$(ssh_db 'grep "^MYSQL_PASSWORD=" ~/company-cms-db/.env | cut -d= -f2-')
ssh_web "cd ~/company-cms && cp .env .env.aiven-backup && chmod 600 .env.aiven-backup
  sed -i -E 's#^DB_URL=.*#DB_URL=jdbc:mysql://$DB_IP:3306/company_cms?characterEncoding=UTF-8\&serverTimezone=Asia/Seoul#' .env
  sed -i -E 's#^DB_USERNAME=.*#DB_USERNAME=cms_app#' .env
  sed -i -E 's#^DB_PASSWORD=.*#DB_PASSWORD=$app_pw#' .env
  docker compose up -d --force-recreate backend >/dev/null && echo '  백엔드 재기동 중 (약 90초)'"
for i in $(seq 1 24); do sleep 10; s=$(curl -s -o /dev/null -w '%{http_code}' https://$DOMAIN/api/categories); [ "$s" = "200" ] && break; done
echo "  /api/categories → $s"

echo "▸ 4/4 확인"
ssh_web 'docker compose -f ~/company-cms/docker-compose.yml logs backend --since 3m 2>/dev/null | grep -E "Database: jdbc|Started CmsApplication|ERROR" | tail -3'
curl -s -o /dev/null -w "  공지 목록 API: %{time_total}s (이전 Aiven: ~0.6s)\n" "https://$DOMAIN/api/posts?categorySlug=notice&size=3"
echo
echo "✓ 전환 끝. 되돌리려면 웹 VM 에서: cp ~/company-cms/.env.aiven-backup ~/company-cms/.env && docker compose up -d --force-recreate backend"
echo "  며칠 문제 없으면 Aiven 서비스를 콘솔에서 삭제하고, 이 PC 의 application-local.yml 은 deploy/scripts/db-tunnel.ps1 로 바꾼다 (README)"
