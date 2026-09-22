#!/usr/bin/env bash
#
# 운영 서버(.env)의 첨부파일 저장소 설정(FILE_STORAGE, S3_*)을 이 PC 의 application-local.yml 로 가져온다.
#
# DB(Aiven)는 여러 PC·서버가 공유하는데 첨부파일 저장소가 PC 마다 다르면(로컬 디스크) 다른 곳에서 올린
# 파일을 못 받는다. 운영 서버가 쓰는 버킷 설정을 그대로 가져와 로컬 개발도 같은 버킷을 쓰게 한다.
# 비밀값(접근 키)은 ssh 로 읽어 파일에만 쓰고 화면에는 키 이름만 보여준다.
#
#   wsl bash deploy/scripts/sync-local-storage.sh          # 설정 가져오기
#
# 서버 접속 정보는 deploy-oracle.sh 위저드가 남긴 deploy/.oracle-wizard.env 에서 읽는다.
# 그 다음, 이 PC 의 uploads/ 에만 있는 파일을 버킷으로 올리려면 (백엔드가 꺼진 상태에서):
#   cms/gradlew.bat -p cms bootRun --args="--file.migrate-uploads-to-s3=true"
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
WIZARD_ENV="$ROOT_DIR/deploy/.oracle-wizard.env"
LOCAL_YML="$ROOT_DIR/cms/src/main/resources/application-local.yml"
REMOTE_DIR="company-cms"
KEYS=(FILE_STORAGE S3_ENDPOINT S3_REGION S3_BUCKET S3_ACCESS_KEY S3_SECRET_KEY)

[[ -f "$WIZARD_ENV" ]] || { echo "먼저 deploy-oracle.sh 위저드를 한 번 완주해야 합니다 ($WIZARD_ENV 없음)"; exit 1; }
[[ -f "$LOCAL_YML" ]] || { echo "$LOCAL_YML 이 없습니다. application-local.yml.example 을 복사해 먼저 만드세요."; exit 1; }

# 위저드 메모리에서 접속 정보만 읽는다 (Windows 에서 저장돼 CR 이 붙어 있을 수 있다)
SSH_KEY=""; SSH_USER=""; SERVER_IP=""
while IFS='=' read -r k v; do
  v="${v%$'\r'}"
  case "$k" in SSH_KEY|SSH_USER|SERVER_IP) printf -v "$k" '%s' "$v" ;; esac
done < "$WIZARD_ENV"
SSH_KEY="${SSH_KEY/#\~/$HOME}"
[[ -n "$SSH_KEY" && -n "$SSH_USER" && -n "$SERVER_IP" ]] || { echo "$WIZARD_ENV 에 SSH_KEY/SSH_USER/SERVER_IP 가 없습니다."; exit 1; }

echo "▸ $SSH_USER@$SERVER_IP 의 .env 에서 저장소 설정을 읽습니다 (값은 화면에 보이지 않습니다)..."
remote=$(ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 "$SSH_USER@$SERVER_IP" \
  "grep -E '^(FILE_STORAGE|S3_ENDPOINT|S3_REGION|S3_BUCKET|S3_ACCESS_KEY|S3_SECRET_KEY)=' $REMOTE_DIR/.env")

# 값은 첫 '=' 뒤 전부. (IFS='=' read 로 나누면 값 끝의 '=' 가 잘려 나가 base64 비밀 키가 깨진다)
declare -A VAL
while IFS= read -r line; do
  line="${line%$'\r'}"
  [[ -n "$line" ]] && VAL["${line%%=*}"]="${line#*=}"
done <<< "$remote"
for k in "${KEYS[@]}"; do
  [[ -n "${VAL[$k]:-}" ]] || { echo "서버 .env 에 $k 가 없습니다. 서버가 아직 오브젝트 스토리지를 쓰지 않는 것 같습니다."; exit 1; }
done
echo "  읽은 키: ${KEYS[*]}"

# application-local.yml 의 기존 file: 블록(최상위 file: 부터 다음 최상위 키 전까지)을 지우고 새 블록을 끝에 붙인다
cp "$LOCAL_YML" "$LOCAL_YML.bak"
awk '
  /^file:/ { skip = 1; next }
  skip && /^[^[:space:]#]/ { skip = 0 }
  !skip { print }
' "$LOCAL_YML.bak" > "$LOCAL_YML"
# 파일 끝이 줄바꿈으로 끝나게 맞춘다
[[ -z "$(tail -c1 "$LOCAL_YML")" ]] || printf '\n' >> "$LOCAL_YML"
{
  printf '\n'
  printf '# 첨부파일 저장소. 운영 서버와 같은 버킷을 쓴다 (deploy/scripts/sync-local-storage.sh 가 서버 .env 에서 가져와 쓴 값).\n'
  printf 'file:\n'
  printf '  storage: %s\n' "${VAL[FILE_STORAGE]}"
  printf '  s3:\n'
  printf '    endpoint: "%s"\n' "${VAL[S3_ENDPOINT]}"
  printf '    region: "%s"\n' "${VAL[S3_REGION]}"
  printf '    bucket: "%s"\n' "${VAL[S3_BUCKET]}"
  printf '    access-key: "%s"\n' "${VAL[S3_ACCESS_KEY]}"
  printf '    secret-key: "%s"\n' "${VAL[S3_SECRET_KEY]}"
} >> "$LOCAL_YML"
rm -f "$LOCAL_YML.bak"
echo "✓ $LOCAL_YML 에 file.storage=${VAL[FILE_STORAGE]} 와 S3 설정을 썼습니다. 로컬 백엔드를 다시 띄우면 적용됩니다."
