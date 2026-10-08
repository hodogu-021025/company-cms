# 기여 안내

이슈와 풀 리퀘스트를 환영합니다. 작은 수정(오타, 문서)은 바로 PR 을 올려도 되고, 동작을 바꾸는 변경은 먼저 이슈로 방향을 맞추면 서로 시간이 절약됩니다.

## 개발 환경

[README 의 "로컬에서 실행하기"](README.md#로컬에서-실행하기) 를 따릅니다. 백엔드는 Java 21, 프런트엔드는 Node.js 24 기준입니다.

## 브랜치와 커밋

- `master` 가 운영 브랜치입니다. 작업은 브랜치를 따서 PR 로 올립니다.
- 커밋 제목은 **무엇이 어떻게 달라졌는지**를 한 줄로 적습니다 (예: `Attendance: no record stays "근무 중" forever`). 본문에는 왜 그렇게 했는지를 적습니다.
- 생성형 AI 를 사용해 작성한 커밋에는 `Co-Authored-By:` 트레일러로 표시합니다.

## 코드 규칙

- 주변 코드의 스타일과 주석 밀도를 따릅니다. 별도 포매터(prettier)는 쓰지 않고, 프런트엔드는 `npm run lint`(oxlint), 백엔드는 컴파일 경고 없음을 기준으로 합니다.
- 주석은 한국어로, **왜** 그렇게 했는지를 적습니다.
- UI 에서 이모지를 아이콘으로 쓰지 않습니다. `frontend/src/image` 의 이미지 자산을 사용합니다.
- 공개 화면의 예시 문구·샘플 데이터는 긍정적인 내용으로 씁니다.

## 데이터베이스 마이그레이션

- 스키마 변경은 `cms/src/main/resources/db/migration` 에 **새 버전 파일**(`V61__...sql` 처럼 다음 번호)로 추가합니다.
- 이미 커밋된 마이그레이션 파일은 수정하지 않습니다. 운영 DB 에 적용된 뒤라 체크섬이 어긋납니다.

## 테스트

PR 에는 바꾼 동작을 확인하는 테스트가 있어야 합니다.

```bash
cd cms && JAVA_TOOL_OPTIONS="-Duser.timezone=UTC" ./gradlew test
cd frontend && npm test && npm run lint && npx tsc --noEmit -p tsconfig.app.json
```

CI(`.github/workflows/ci.yml`)가 PR 마다 같은 것을 실행합니다.

## 절대 커밋하지 않는 것

- `.env`, `cms/src/main/resources/application-local.yml`, SSH 키, 비밀번호·API 키·토큰이 들어간 어떤 파일도. 템플릿은 `*.example` 파일로만 둡니다.
- 운영 데이터 덤프(`*.sql` 덤프, 개인정보가 들어간 파일).
- IDE 설정(`.idea/`), 빌드 산출물, `node_modules`.

## PR 체크리스트

- [ ] 테스트·린트·타입체크 통과
- [ ] 새 마이그레이션은 새 버전 번호로 추가했고 기존 파일은 손대지 않음
- [ ] 비밀값·개인정보가 포함되지 않음
- [ ] 사용자에게 보이는 문구는 한국어, 이모지 아이콘 없음
- [ ] 설명에 무엇을·왜 바꿨는지와 확인 방법을 적음
