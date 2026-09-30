import { leaveStatusLabel, type LeaveRequest } from "../../api/leaves";
import { formatDateTime } from "../../lib/format";

// 휴가 신청 목록과 승인함이 함께 쓰는 조각: 상태 칩, 결정 내역, 작은 버튼 스타일

// 테마 토큰을 써서 어두운 테마에서도 읽히게 한다
const STATUS_COLOR: Record<string, string> = {
  "팀장 승인 대기": "var(--color-warning)",
  "관리자 승인 대기": "var(--color-warning)",
  승인: "var(--color-success)",
  반려: "var(--color-danger)",
  취소: "var(--color-text-muted)",
};

export function StatusChip({ leave }: { leave: Pick<LeaveRequest, "status" | "step"> }) {
  const label = leaveStatusLabel(leave);
  const color = STATUS_COLOR[label] ?? "var(--color-text-muted)";
  return (
    <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 12, fontWeight: 600, color, border: `1px solid ${color}`, backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)` }}>
      {label}
    </span>
  );
}

// 누가 언제 어떤 메모로 결정했는지
export function DecisionTrail({ leave }: { leave: LeaveRequest }) {
  const lines: string[] = [];
  if (leave.teamLeadDecidedAt) {
    lines.push(`팀장 ${leave.teamLeadName ?? ""} · ${formatDateTime(leave.teamLeadDecidedAt)}${leave.teamLeadNote ? ` · ${leave.teamLeadNote}` : ""}`);
  }
  if (leave.adminDecidedAt) {
    lines.push(`관리자 ${leave.adminName ?? ""} · ${formatDateTime(leave.adminDecidedAt)}${leave.adminNote ? ` · ${leave.adminNote}` : ""}`);
  }
  if (lines.length === 0) return null;
  return (
    <span style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 12, color: "var(--color-text-muted)" }}>
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </span>
  );
}
