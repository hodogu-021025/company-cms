# syntax=docker/dockerfile:1
#
# 백엔드(Spring Boot) 이미지. 빌드 컨텍스트는 cms/ 디렉터리다 (docker-compose.yml 참고).
#
#   1) build   : JDK 21 + Gradle 래퍼로 bootJar 생성. 테스트는 CI(.github/workflows/ci.yml)가
#                별도 MySQL로 이미 돌리므로 여기서는 생략한다 (-x test).
#   2) extract : 실행 가능 jar를 Spring Boot 레이어(의존성 / 로더 / 애플리케이션)로 풀어놓는다.
#                코드만 바뀌면 의존성 레이어는 캐시가 살아 있어 재빌드·재배포가 빨라진다.
#   3) runtime : JRE만 든 작은 이미지에서 non-root로 실행. 빌드 끝에 한 번 띄워 보며 CDS 아카이브(app.jsa)를 만든다.

# --platform=$BUILDPLATFORM: jar는 CPU 아키텍처와 무관하므로 빌드 단계는 항상 빌드 머신의 아키텍처(CI: amd64)로
# 실행한다. 이렇게 해야 arm64 이미지를 만들 때(Oracle Ampere VM용) Gradle 빌드가 QEMU 에뮬레이션으로
# 수십 분씩 걸리지 않는다. 런타임 단계만 목표 아키텍처의 JRE를 쓴다.
FROM --platform=$BUILDPLATFORM eclipse-temurin:21-jdk AS build
WORKDIR /workspace

# 의존성 해석에 필요한 파일만 먼저 복사해서, 소스가 바뀌어도 Gradle 배포판 다운로드 레이어는 재사용한다.
COPY gradlew build.gradle settings.gradle ./
COPY gradle gradle
# git 인덱스에 실행 비트가 빠져 있어도 상관없도록 명시적으로 켠다.
RUN chmod +x gradlew && ./gradlew --no-daemon --version

COPY src src
# ~/.gradle 캐시 마운트: 이미지에는 남지 않고 호스트의 BuildKit 캐시에만 남아 다음 빌드에서 재사용된다.
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew --no-daemon bootJar -x test

FROM --platform=$BUILDPLATFORM eclipse-temurin:21-jre-alpine AS extract
WORKDIR /app
# bootJar 태스크만 실행했으므로 build/libs에는 실행 가능 jar 하나만 있다 (-plain.jar 없음).
COPY --from=build /workspace/build/libs/*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination extracted

# alpine 기반 JRE: 우분투 기반보다 이미지가 절반 이하라 GHCR 푸시/서버 pull이 빠르다.
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# 업로드 파일은 컨테이너가 교체돼도 남아야 하므로 볼륨으로 뺀다 (application-prod.yml의 FILE_UPLOAD_DIR 기본값과 동일).
# TZ: JVM 기본 시간대. 로컬 PC(KST)에서 기록되던 시각과 같은 기준을 유지한다. alpine은 tzdata를 따로 넣어야 한다.
ENV SPRING_PROFILES_ACTIVE=prod \
    FILE_UPLOAD_DIR=/var/lib/company-cms/uploads \
    TZ=Asia/Seoul \
    JAVA_OPTS=""

RUN apk add --no-cache tzdata \
    && addgroup -S app && adduser -S -G app -h /app -s /sbin/nologin app \
    && mkdir -p /var/lib/company-cms/uploads \
    && chown -R app:app /var/lib/company-cms /app

# 변경 빈도가 낮은 레이어부터 복사해야 Docker 레이어 캐시 효과가 난다.
COPY --from=extract --chown=app:app /app/extracted/dependencies/ ./
COPY --from=extract --chown=app:app /app/extracted/spring-boot-loader/ ./
COPY --from=extract --chown=app:app /app/extracted/snapshot-dependencies/ ./
COPY --from=extract --chown=app:app /app/extracted/application/ ./

USER app

# CDS(클래스 데이터 공유) 아카이브: 앱을 한 번 컨텍스트 초기화까지만 띄워(spring.context.exit=onRefresh) 그때 읽은 클래스를
# app.jsa 로 저장해 두면, 실제 기동 때 클래스를 jar 에서 다시 읽고 검증하는 일을 건너뛴다. CPU 가 약한 서버(Oracle Micro)에서
# 기동이 90초 가까이 걸려 배포 때마다 그만큼 끊겼는데, 그 대부분이 클래스 로딩이다.
#  - 빌드 중에는 DB 가 없으므로 Flyway 를 끄고 Hibernate 가 JDBC 메타데이터를 읽지 않게 한다 (DB 에 한 번도 붙지 않는다).
#    그 때문에 Flyway·스키마 검증 쪽 클래스 일부는 아카이브에 빠지지만, 나머지만으로도 효과가 난다.
#  - 값들은 학습 실행용 가짜다 (이미지에 비밀값이 남지 않는다). 실제 값은 실행 때 .env 로 들어온다.
#    MAIL_PASSWORD 도 가짜를 넣는다: 운영 프로필은 메일 설정이 비면 뜨지 않는다(MailConfig). 기동 중에 메일 서버에 붙지는 않는다.
#  - 아카이브는 JVM·아키텍처·클래스패스별이라 이 런타임 단계(목표 플랫폼별)에서 만든다. 맞지 않으면 JVM 이 조용히 무시하고 평소처럼 뜬다.
#  - "Skipping ... Unsupported location" 경고(프록시·런타임 생성 클래스)는 정상이라 버린다.
RUN SPRING_PROFILES_ACTIVE=prod \
    DB_URL="jdbc:mysql://127.0.0.1:1/cds_training" DB_USERNAME=cds DB_PASSWORD=cds \
    JWT_SECRET="cds-training-only-not-a-real-secret-0123456789" ADMIN_BOOTSTRAP_PASSWORD=cds-training-only \
    CORS_ALLOWED_ORIGINS=https://example.invalid FILE_STORAGE=local FILE_UPLOAD_DIR=/tmp/cds-uploads MAIL_PASSWORD=cds-training-only \
    java -XX:ArchiveClassesAtExit=app.jsa -Xlog:cds=error \
      -Dspring.context.exit=onRefresh \
      -Dspring.flyway.enabled=false \
      -Dspring.jpa.hibernate.ddl-auto=none \
      -Dspring.jpa.database-platform=org.hibernate.dialect.MySQLDialect \
      -Dspring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false \
      -jar app.jar > /tmp/cds-training.log 2>&1 \
    || { tail -40 /tmp/cds-training.log; exit 1; }; \
    test -s app.jsa && rm -rf /tmp/cds-uploads /tmp/cds-training.log

VOLUME ["/var/lib/company-cms/uploads"]
EXPOSE 8080

# busybox nc로 포트만 확인한다 (DB를 건드리는 HTTP 요청은 헬스체크마다 쿼리를 날리게 되므로 피한다).
# Spring Boot는 컨텍스트 초기화가 끝난 뒤에야 8080을 열기 때문에 "포트가 열렸다 = 요청 받을 준비가 됐다"로 봐도 된다.
HEALTHCHECK --interval=15s --timeout=3s --start-period=60s --retries=5 \
    CMD nc -z 127.0.0.1 8080 || exit 1

# -XX:SharedArchiveFile: 위에서 만든 CDS 아카이브를 쓴다 (없거나 맞지 않으면 JVM 이 무시하고 그냥 뜬다)
ENTRYPOINT ["sh", "-c", "exec java -XX:SharedArchiveFile=app.jsa $JAVA_OPTS -jar app.jar"]
