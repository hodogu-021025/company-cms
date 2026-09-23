#!/usr/bin/env bash
# 매일 새벽 DB 전체를 덤프해 Object Storage 버킷(db-backups/ 아래)에 올린다. setup-db-vm.sh 가 cron 에 건다.
#   - 로컬 backups/ 에는 최근 7일, 버킷에는 최근 30일치만 남긴다
#   - Aiven 이 해 주던 자동 백업의 대체. 복구: 파일을 받아 `gunzip -c 파일 | docker compose exec -T mysql mysql -uroot -p company_cms`
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a

mkdir -p backups
stamp=$(date +%Y%m%d-%H%M)
file="backups/company_cms-$stamp.sql.gz"
docker compose exec -T mysql mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --set-gtid-purged=OFF company_cms | gzip > "$file"
echo "dumped $(du -h "$file" | cut -f1) -> $file"

# 버킷으로 (웹 VM 과 같은 amazon/aws-cli 이미지, 자격 증명은 환경 변수로만 넘긴다).
# 최신 aws-cli 는 업로드에 청크 인코딩 체크섬을 쓰는데 Oracle 의 S3 호환 API 가 이를 거부하므로(NotImplemented) 필요할 때만 계산하게 한다
AWS_ENV=(-e AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY" -e AWS_SECRET_ACCESS_KEY="$S3_SECRET_KEY" -e AWS_DEFAULT_REGION="$S3_REGION" -e AWS_REQUEST_CHECKSUM_CALCULATION=when_required -e AWS_RESPONSE_CHECKSUM_VALIDATION=when_required)
docker run --rm "${AWS_ENV[@]}" -v "$PWD/backups:/backups:ro" amazon/aws-cli s3 cp "/backups/$(basename "$file")" "s3://$S3_BUCKET/db-backups/$(basename "$file")" --endpoint-url "$S3_ENDPOINT" --only-show-errors
echo "uploaded to s3://$S3_BUCKET/db-backups/"

# 오래된 것 정리
find backups -name 'company_cms-*.sql.gz' -mtime +7 -delete
cutoff=$(date -d '30 days ago' +%Y%m%d)
docker run --rm "${AWS_ENV[@]}" amazon/aws-cli s3 ls "s3://$S3_BUCKET/db-backups/" --endpoint-url "$S3_ENDPOINT" | awk '{print $4}' | while read -r name; do
  d=$(echo "$name" | sed -E 's/company_cms-([0-9]{8})-.*/\1/')
  if [[ "$d" =~ ^[0-9]{8}$ && "$d" < "$cutoff" ]]; then
    docker run --rm "${AWS_ENV[@]}" amazon/aws-cli s3 rm "s3://$S3_BUCKET/db-backups/$name" --endpoint-url "$S3_ENDPOINT" --only-show-errors
  fi
done
