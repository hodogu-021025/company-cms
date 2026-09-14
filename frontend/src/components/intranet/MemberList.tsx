import type { DepartmentMember } from "../../api/departments";
import { formatPresence } from "../../api/messenger";
import basicProfile from "../../image/basic_profile.webp";

// 구성원 사진. 아직 개인 사진 업로드가 없어 모두 기본 프로필을 쓴다 (사진 기능이 생기면 member 의 사진 주소로 바꾼다)
function avatarOf(_member: DepartmentMember): string {
  return basicProfile;
}

// 부서 구성원 목록 (내 부서·조직도 공용). 팀장·관리자 배지와 접속 상태를 보여준다
export function MemberList({ members, myUserId, compact = false }: { members: DepartmentMember[]; myUserId: number | null; compact?: boolean }) {
  if (members.length === 0) {
    return <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-muted)" }}>구성원이 없습니다.</p>;
  }
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(auto-fill, minmax(220px, 1fr))", gap: compact ? 6 : 10 }}>
      {members.map((m) => (
        <li key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: compact ? "6px 8px" : "10px 12px", borderRadius: 10, border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)" }} aria-label={`${m.fullName} 구성원`}>
          <img
            src={avatarOf(m)}
            alt=""
            width={compact ? 56 : 72}
            height={compact ? 56 : 72}
            style={{
              width: compact ? 56 : 72,
              height: compact ? 56 : 72,
              borderRadius: "50%",
              objectFit: "cover",
              flexShrink: 0,
              alignSelf: "flex-start",
              // 팀장은 파란 테두리로 구분
              border: `2px solid ${m.manager ? "var(--color-primary)" : "var(--color-border)"}`,
              backgroundColor: "var(--color-surface)",
            }}
          />
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0, gap: 2 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 14, color: "var(--color-text)" }}>{m.fullName}</strong>
              {m.manager && <Badge color="var(--color-primary)">팀장</Badge>}
              {m.admin && <Badge color="#7c3aed">관리자</Badge>}
              {m.id === myUserId && <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>(나)</span>}
            </span>
            <span style={{ fontSize: 12, color: m.online ? "#16a34a" : "var(--color-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {formatPresence(m.online, m.lastSeenAt)}
            </span>
            {/* 연락처: 이메일은 메일 링크, 전화는 있을 때만 */}
            <a href={`mailto:${m.email}`} style={{ fontSize: 12, color: "var(--color-text-muted)", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {m.email}
            </a>
            {m.phoneNumber && (
              <a href={`tel:${m.phoneNumber}`} style={{ fontSize: 12, color: "var(--color-text-muted)", textDecoration: "none", whiteSpace: "nowrap" }}>
                {m.phoneNumber}
              </a>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Badge({ color, children }: { color: string; children: string }) {
  return (
    <span style={{ padding: "1px 7px", borderRadius: 999, fontSize: 11, fontWeight: 700, color, border: `1px solid ${color}`, backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)` }}>
      {children}
    </span>
  );
}
