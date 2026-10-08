# DB 전용 VM (Aiven → Oracle 사설망 MySQL 이전)

Aiven MySQL 은 인도(벵갈루루)에 있어 오사카의 웹 VM 에서 왕복 120~180ms 가 걸렸다. 같은 서브넷의 VM 에 MySQL 을 두면 1ms 미만.

## 1. Oracle 콘솔에서 VM 만들기 (사람이)

Compute → Instances → **Create instance**

| 항목 | 값 |
|---|---|
| Name | `company-cms-db` |
| Compartment / AD | 웹 VM 과 같은 것 (`AP-OSAKA-1-AD-1`) |
| Image | Canonical Ubuntu 24.04 (웹 VM 과 같은 것) |
| Shape | `VM.Standard.E2.1.Micro` (Always Free 두 번째 VM) — 또는 `VM.Standard.A1.Flex` 1 OCPU / 6GB (ARM, 용량 있을 때) |
| Networking | 웹 VM 과 **같은 VCN·같은 서브넷** (`10.0.0.0/24`) |
| Public IP | **Do not assign** (인터넷에 노출하지 않는다. 접속은 웹 VM 을 거친다) |
| SSH key | 웹 VM 에 등록된 것과 같은 공개키 (`company-cms-desktop`) |
| Boot volume | 기본 (47GB) |

만든 뒤 **Private IP** 를 적어 둔다 (`deploy/.oracle-wizard.env` 에 `DB_IP=<사설 IP>` 로 두면 스크립트들이 읽는다).

### 보안 목록에 3306 열기
Networking → Virtual cloud networks → 그 VCN → Security Lists → 서브넷의 목록 → **Add Ingress Rule**:
Source `10.0.0.0/24`, IP Protocol `TCP`, Destination port `3306`. (서브넷 안에서만 열린다.)

## 2. 준비·이전 (PC 의 Git Bash 에서)

```bash
bash deploy/scripts/setup-db-vm.sh <DB VM 사설 IP>    # Docker, 방화벽, MySQL 8.4 기동, 백업 cron
bash deploy/scripts/migrate-db.sh <DB VM 사설 IP>     # Aiven 덤프 → 가져오기 → 행 수 비교 → 웹 VM 전환 (다운타임 ~2분)
```

이전은 2026-09 에 끝났다. 되돌리기용으로 웹 VM 에 남겨 두었던 `.env.aiven-backup` 은 2026-10-07 에 지웠고, Aiven 서비스도 정리 대상이라 이제 Aiven 으로 되돌리는 길은 없다 (복구는 아래 백업으로).

## 3. 그 뒤

- **개발 PC**: 예약 작업 `company-cms-db-tunnel` 이 로그온 때와 5분마다 `db-tunnel.ps1` 을 창 없이(wscript) 돌려 localhost:3307 → DB VM 3306 터널이 없으면 띄운다 (등록 명령은 db-tunnel.ps1 머리 주석).
  `application-local.yml` 은 url `jdbc:mysql://localhost:3307/company_cms?characterEncoding=UTF-8&serverTimezone=Asia/Seoul`, username `cms_app`, password 는 DB VM 의 `MYSQL_PASSWORD`.
  다른 PC 를 새로 쓰면 같은 예약 작업을 등록한다.
- **백업**: DB VM 이 매일 04:10 `backup.sh` 로 덤프해 버킷 `db-backups/` 에 올린다 (버킷 30일, 로컬 7일). 복구는 backup.sh 머리 주석.
- **Aiven 삭제**: 며칠 지켜본 뒤 Aiven 콘솔에서 서비스 삭제 (무료 플랜이라 비용은 없지만 옛 비밀번호가 남아 있지 않게).
- **DB VM 에 직접 들어가기**: `ssh -i ~/.ssh/company-cms-oracle -o ProxyCommand="ssh -i ~/.ssh/company-cms-oracle -W %h:%p ubuntu@<웹 VM 공인 IP>" ubuntu@<DB VM 사설 IP>`
