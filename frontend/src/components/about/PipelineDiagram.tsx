import { useState, type CSSProperties } from "react";
import { useInView } from "./hooks";

interface PipelineNode {
  id: string;
  title: string;
  caption: string;
  details: string[];
}

// 이 사이트가 실제로 배포되는 경로. 순서 = 화살표 방향.
const NODES: PipelineNode[] = [
  { id: "push", title: "git push", caption: "master", details: ["master 푸시가 파이프라인을 시작합니다.", "PR 은 테스트와 이미지 빌드까지만 하고 푸시하지 않습니다."] },
  { id: "ci", title: "GitHub Actions", caption: "테스트", details: ["Backend: MySQL 서비스 컨테이너를 띄워 360개가 넘는 테스트 실행", "Frontend: oxlint · vitest 580여 개 · tsc/vite 빌드", "하나라도 실패하면 이미지는 만들어지지 않습니다."] },
  { id: "build", title: "Docker build", caption: "멀티스테이지", details: ["Backend: Temurin 21 JDK 빌드 → JRE alpine 런타임 (약 400MB, non-root)", "Frontend: Node 24 빌드 → nginx:alpine (약 76MB)", "linux/amd64 + linux/arm64 동시 빌드, 빌드 단계는 네이티브·런타임만 에뮬레이션"] },
  { id: "ghcr", title: "GHCR", caption: "이미지 저장소", details: ["ghcr.io/…/company-cms-backend · company-cms-frontend", "태그: latest + sha-<커밋7자리>", "롤백은 sha 태그로 pull 만 하면 됩니다 (1분)"] },
  { id: "vm", title: "Oracle Cloud", caption: "Always Free VM", details: ["docker compose pull && up -d 로 컨테이너 교체", "deploy-oracle.sh --redeploy 한 줄", "첨부파일은 Object Storage(S3 호환)에 있어 컨테이너를 바꿔도 그대로"] },
  { id: "caddy", title: "Caddy", caption: "HTTPS", details: ["Let's Encrypt 인증서 자동 발급·갱신", "HTTP → HTTPS, www → 루트 리다이렉트", "HTTP/3 지원"] },
  { id: "app", title: "Nginx → Spring", caption: "서빙", details: ["nginx: 정적 파일 + /api 리버스 프록시, 요청 본문 1MB · 업로드 경로만 25MB", "실제 IP 는 X-Forwarded-For 로 넘기고, 위조할 수 있는 Forwarded·X-Forwarded-Host 는 버림", "Spring Boot 는 같은 사설망의 DB 전용 VM(MySQL)에 연결"] },
];

const mono: CSSProperties = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" };

// 배포 파이프라인: 노드가 순서대로 나타나고, 그 위를 빛 점이 계속 흘러간다. 노드에 커서를 올리거나
// 누르면 아래 패널에 그 단계의 실제 설정 요약이 뜬다. 좁은 화면에서는 가로로 스크롤한다.
export function PipelineDiagram() {
  const [ref, inView] = useInView<HTMLDivElement>(0.3);
  const [selected, setSelected] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const focus = hovered ?? selected;

  return (
    <div ref={ref}>
      {/* 가로 스크롤 컨테이너는 세로도 잘라내므로, 호버로 커지는 원(1.08배)이 위쪽에서 잘리지 않게 위 여백을 둔다 */}
      <div style={{ overflowX: "auto", padding: "10px 0 8px" }}>
        <div style={{ position: "relative", display: "flex", alignItems: "stretch", gap: 0, minWidth: 900 }}>
          {/* 노드들을 잇는 선과 그 위를 흐르는 점 */}
          <div aria-hidden="true" style={{ position: "absolute", left: "7%", right: "7%", top: 34, height: 1, backgroundColor: "var(--color-border)" }}>
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                height: "100%",
                width: inView ? "100%" : "0%",
                backgroundColor: "var(--color-text)",
                transition: "width 1.6s ease",
              }}
            />
            {inView && (
              <span
                className="about-pipeline-dot"
                style={{
                  position: "absolute",
                  top: -4,
                  width: 9,
                  height: 9,
                  marginLeft: -4,
                  borderRadius: "50%",
                  backgroundColor: "var(--color-text)",
                  boxShadow: "0 0 0 4px color-mix(in srgb, var(--color-text) 15%, transparent)",
                }}
              />
            )}
          </div>

          {NODES.map((node, i) => {
            const isFocus = i === focus;
            return (
              <button
                key={node.id}
                type="button"
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => setSelected(i)}
                aria-pressed={selected === i}
                style={{
                  flex: 1,
                  position: "relative",
                  background: "transparent",
                  border: "none",
                  padding: "0 6px 4px",
                  cursor: "pointer",
                  color: "inherit",
                  opacity: inView ? 1 : 0,
                  transform: inView ? "translateY(0)" : "translateY(14px)",
                  transition: `opacity 0.5s ${i * 120}ms, transform 0.5s ${i * 120}ms`,
                }}
              >
                <span
                  style={{
                    width: 68,
                    height: 68,
                    margin: "0 auto 12px",
                    borderRadius: "50%",
                    border: "1px solid var(--color-text)",
                    backgroundColor: isFocus ? "var(--color-text)" : "var(--color-surface)",
                    color: isFocus ? "var(--color-bg)" : "var(--color-text)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    ...mono,
                    fontSize: 12,
                    fontWeight: 700,
                    transition: "background-color 0.25s, color 0.25s, transform 0.25s",
                    transform: isFocus ? "scale(1.08)" : "scale(1)",
                  }}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span style={{ display: "block", fontSize: 14, fontWeight: 700, whiteSpace: "nowrap" }}>{node.title}</span>
                <span style={{ display: "block", fontSize: 11, color: "var(--color-text-muted)", ...mono, marginTop: 2 }}>{node.caption}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 선택한 단계의 상세 */}
      <div
        style={{
          marginTop: 20,
          padding: "20px 24px",
          borderRadius: 14,
          border: "1px solid var(--color-border)",
          backgroundColor: "var(--color-surface)",
          minHeight: 120,
        }}
      >
        <div style={{ ...mono, fontSize: 11, letterSpacing: 2, color: "var(--color-text-muted)", marginBottom: 6 }}>
          STEP {String(focus + 1).padStart(2, "0")} · {NODES[focus].caption}
        </div>
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 10 }}>{NODES[focus].title}</div>
        <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, fontSize: 14, lineHeight: 1.6, color: "var(--color-text-muted)" }}>
          {NODES[focus].details.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
