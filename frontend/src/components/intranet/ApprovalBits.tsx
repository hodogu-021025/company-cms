import { FORM_LABEL, STATUS_COLOR, STATUS_LABEL, type ApprovalSummary } from "../../api/approvals";

// 결재 문서 양식 표시(기안서·지출결의서)와 상태 표시 (결재함 목록·문서 상세)
export function FormBadge({ form }: { form: ApprovalSummary["form"] }) {
  const color = form === "EXPENSE" ? "var(--color-accent)" : "var(--color-primary)";
  return (
    <span style={{ padding: "2px 8px", fontSize: 12, fontWeight: 600, borderRadius: 6, border: `1px solid ${color}`, color, backgroundColor: "transparent" }}>
      {FORM_LABEL[form]}
    </span>
  );
}

// 진행 중이면 누구 차례인지까지 ("진행 중 · 팀장 · 개발팀")
export function StatusBadge({ doc }: { doc: Pick<ApprovalSummary, "status" | "waitingFor"> }) {
  const color = STATUS_COLOR[doc.status];
  return (
    <span style={{ fontSize: 12, fontWeight: 700, color }}>
      {STATUS_LABEL[doc.status]}
      {doc.status === "IN_PROGRESS" && doc.waitingFor && <span style={{ fontWeight: 500 }}> · {doc.waitingFor} 결재 차례</span>}
    </span>
  );
}
