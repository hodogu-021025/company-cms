import { useState, type CSSProperties } from "react";
import { useInView } from "./hooks";

interface ErdNode {
  id: string;
  x: number;
  y: number;
  columns: string[];
  note?: string;
}

interface ErdEdge {
  from: string;
  to: string;
  label: string;
}

// 실제 스키마(전체 40개 테이블) 가운데 회원·게시판·문의의 뼈대 테이블만 요약한 노드. 좌표는 viewBox(0 0 900 420) 기준, 노드 크기는 NODE_W × NODE_H.
const NODES: ErdNode[] = [
  { id: "users", x: 40, y: 190, columns: ["user_id PK", "username UNIQUE", "password_hash", "full_name", "email UNIQUE", "phone_number", "status", "plan · billing_cycle", "password_changed_at"] },
  { id: "roles", x: 40, y: 50, columns: ["role_id PK", "role_name UNIQUE", "description"], note: "user_roles 로 N:M" },
  { id: "access_logs", x: 40, y: 330, columns: ["log_id PK", "ip_address", "user_agent", "request_uri", "accessed_at"], note: "FK 없음 · 방문 통계용" },
  { id: "categories", x: 320, y: 50, columns: ["category_id PK", "name", "access_level (PUBLIC/EMPLOYEE/ADMIN)", "sort_order"] },
  { id: "posts", x: 320, y: 190, columns: ["post_id PK", "category_id FK", "author_id FK", "title", "content", "published_at", "view_count"] },
  { id: "post_attachments", x: 320, y: 330, columns: ["attachment_id PK", "post_id FK", "original_filename", "stored_path", "file_size"] },
  { id: "inquiries", x: 600, y: 190, columns: ["inquiry_id PK", "submitted_by_user_id FK", "assigned_user_id FK", "inquirer_name · email · phone", "subject · message", "status (PENDING/COMPLETED)"] },
  { id: "inquiry_answers", x: 600, y: 50, columns: ["answer_id PK", "inquiry_id FK", "author_id FK", "content", "created_at"] },
  { id: "inquiry_attachments", x: 600, y: 330, columns: ["attachment_id PK", "inquiry_id FK", "original_filename", "stored_path", "file_size"] },
];

const EDGES: ErdEdge[] = [
  { from: "users", to: "roles", label: "N:M" },
  { from: "users", to: "posts", label: "author" },
  { from: "categories", to: "posts", label: "1:N" },
  { from: "posts", to: "post_attachments", label: "1:N" },
  { from: "users", to: "inquiries", label: "submitted / assigned" },
  { from: "inquiries", to: "inquiry_answers", label: "1:N" },
  { from: "inquiries", to: "inquiry_attachments", label: "1:N" },
  { from: "users", to: "inquiry_answers", label: "author" },
];

const NODE_W = 190;
const NODE_H = 46;

function center(node: ErdNode) {
  return { cx: node.x + NODE_W / 2, cy: node.y + NODE_H / 2 };
}

// 노드 테두리에서 시작·끝나도록 두 중심을 잇는 선을 사각형 경계까지 잘라낸다.
function clipToRect(from: { cx: number; cy: number }, to: { cx: number; cy: number }) {
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  const sx = Math.abs(dx) > 0 ? NODE_W / 2 / Math.abs(dx) : Infinity;
  const sy = Math.abs(dy) > 0 ? NODE_H / 2 / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: from.cx + dx * s, y: from.cy + dy * s };
}

const labelStyle: CSSProperties = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" };

// 살아 있는 ERD: 화면에 들어오면 관계선이 그려지고, 노드에 커서를 올리면 연결된 관계만 남기고
// 나머지는 흐려진다. 옆 패널에는 그 테이블의 컬럼 요약이 뜬다. 터치 기기에서는 탭으로 선택한다.
export function ErdDiagram() {
  const [ref, inView] = useInView<HTMLDivElement>(0.3);
  const [selected, setSelected] = useState<string>("users");
  const [hovered, setHovered] = useState<string | null>(null);
  const focus = hovered ?? selected;

  const related = new Set<string>([focus]);
  EDGES.forEach((edge) => {
    if (edge.from === focus) related.add(edge.to);
    if (edge.to === focus) related.add(edge.from);
  });
  const focusNode = NODES.find((n) => n.id === focus)!;

  return (
    <div ref={ref} className={`about-erd${inView ? " is-visible" : ""}`} style={{ display: "grid", gap: 24, alignItems: "start" }}>
      <div style={{ overflowX: "auto" }}>
        <svg viewBox="0 0 830 420" role="img" aria-label="데이터베이스 관계도" style={{ width: "100%", minWidth: 640, display: "block" }}>
          {/* 관계선: pathLength=1 로 정규화해 dashoffset 1→0 으로 "그려지는" 효과를 낸다 */}
          {EDGES.map((edge, i) => {
            const a = center(NODES.find((n) => n.id === edge.from)!);
            const b = center(NODES.find((n) => n.id === edge.to)!);
            const p1 = clipToRect(a, b);
            const p2 = clipToRect(b, a);
            const active = edge.from === focus || edge.to === focus;
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            return (
              <g key={`${edge.from}-${edge.to}`} style={{ opacity: hovered || selected ? (active ? 1 : 0.18) : 1, transition: "opacity 0.25s" }}>
                <line
                  className="about-erd-edge"
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  pathLength={1}
                  stroke="var(--color-text)"
                  strokeWidth={active ? 2 : 1.2}
                  style={{ transitionDelay: `${i * 90}ms` }}
                />
                <circle cx={p2.x} cy={p2.y} r={3.5} fill="var(--color-text)" style={{ opacity: inView ? 1 : 0, transition: `opacity 0.3s ${600 + i * 90}ms` }} />
                {active && (
                  <text x={mx} y={my - 6} textAnchor="middle" fontSize={10} fill="var(--color-text-muted)" style={labelStyle}>
                    {edge.label}
                  </text>
                )}
              </g>
            );
          })}

          {NODES.map((node, i) => {
            const isFocus = node.id === focus;
            const dim = !related.has(node.id);
            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onMouseEnter={() => setHovered(node.id)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => setSelected(node.id)}
                style={{
                  cursor: "pointer",
                  opacity: inView ? (dim ? 0.3 : 1) : 0,
                  transform: `translate(${node.x}px, ${node.y}px) translateY(${inView ? 0 : 12}px)`,
                  transition: `opacity 0.5s ${i * 60}ms, transform 0.5s ${i * 60}ms`,
                }}
              >
                <rect width={NODE_W} height={NODE_H} rx={10} fill={isFocus ? "var(--color-text)" : "var(--color-surface)"} stroke="var(--color-text)" strokeWidth={isFocus ? 1.5 : 1} />
                <text x={14} y={NODE_H / 2 + 5} fontSize={14} fontWeight={700} fill={isFocus ? "var(--color-bg)" : "var(--color-text)"} style={labelStyle}>
                  {node.id}
                </text>
                <text x={NODE_W - 14} y={NODE_H / 2 + 5} textAnchor="end" fontSize={10} fill={isFocus ? "var(--color-bg)" : "var(--color-text-muted)"} style={labelStyle}>
                  {node.columns.length} cols
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 선택한 테이블의 컬럼 미리보기 */}
      <aside
        style={{
          padding: "18px 20px",
          borderRadius: 14,
          border: "1px solid var(--color-border)",
          backgroundColor: "var(--color-surface)",
          minHeight: 260,
        }}
      >
        <div style={{ ...labelStyle, fontSize: 11, letterSpacing: 2, color: "var(--color-text-muted)", marginBottom: 6 }}>TABLE</div>
        <div style={{ ...labelStyle, fontSize: 18, fontWeight: 700, marginBottom: 12 }}>{focusNode.id}</div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5 }}>
          {focusNode.columns.map((column) => (
            <li key={column} style={{ ...labelStyle, display: "flex", gap: 8, alignItems: "baseline" }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: column.includes("PK") ? "var(--color-text)" : "var(--color-border)", flexShrink: 0, position: "relative", top: -1 }} />
              <span style={{ color: column.includes("PK") ? "var(--color-text)" : "var(--color-text-muted)" }}>{column}</span>
            </li>
          ))}
        </ul>
        {focusNode.note && <p style={{ margin: "14px 0 0", fontSize: 12, color: "var(--color-text-muted)" }}>{focusNode.note}</p>}
        <p style={{ margin: "14px 0 0", fontSize: 11, color: "var(--color-text-muted)" }}>노드에 커서를 올리거나 눌러 보세요</p>
      </aside>
    </div>
  );
}
