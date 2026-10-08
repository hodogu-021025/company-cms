# syntax=docker/dockerfile:1
#
# 프론트엔드(React/Vite) + nginx 이미지. 빌드 컨텍스트는 **저장소 루트**다 (docker-compose.yml 참고) —
# nginx 설정(deploy/nginx.conf)이 frontend/ 바깥에 있기 때문이다. 루트 .dockerignore가 frontend/와
# deploy/nginx.conf만 컨텍스트에 남긴다.
#
#   1) build   : Node 24로 `npm run build` (tsc -b && vite build) → dist/
#   2) runtime : nginx가 dist/를 서빙하고 /api/는 backend 컨테이너로 프록시한다.

# --platform=$BUILDPLATFORM: 빌드 결과(dist/)는 정적 파일이라 아키텍처와 무관하므로, arm64 이미지를 만들 때도
# 빌드는 빌드 머신(amd64)에서 네이티브로 돌린다. 런타임 nginx만 목표 아키텍처를 쓴다.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
# npm 캐시 마운트: 이미지에는 남지 않고 다음 빌드에서 재사용된다.
RUN --mount=type=cache,target=/root/.npm npm ci

COPY frontend/ ./
# 빌드 시점에 번들에 박히는 공개 설정값. 비어 있어도 빌드된다 (지도가 구글맵 임베드로, 운영자 정보가 데모 값으로 대체될 뿐).
ARG VITE_KAKAO_MAP_KEY=""
ARG VITE_COMPANY_OWNER=""
ARG VITE_COMPANY_ADDRESS=""
ARG VITE_COMPANY_ADDRESS_DETAIL=""
ARG VITE_COMPANY_PHONE=""
ARG VITE_COMPANY_EMAIL=""
ENV VITE_KAKAO_MAP_KEY=$VITE_KAKAO_MAP_KEY     VITE_COMPANY_OWNER=$VITE_COMPANY_OWNER     VITE_COMPANY_ADDRESS=$VITE_COMPANY_ADDRESS     VITE_COMPANY_ADDRESS_DETAIL=$VITE_COMPANY_ADDRESS_DETAIL     VITE_COMPANY_PHONE=$VITE_COMPANY_PHONE     VITE_COMPANY_EMAIL=$VITE_COMPANY_EMAIL
RUN npm run build

FROM nginx:1.27-alpine
# 기본 설정을 우리 것으로 교체한다 (server 블록 하나).
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
