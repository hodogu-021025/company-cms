import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { LEAVE_TYPE_LABEL, fetchLeaveApprovals, formatLeaveDays, formatLeaveRange, onLeaveApprovalsChanged, type LeaveRequest } from "../../api/leaves";
import { isAdmin, isManager } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";

const MAX_ITEMS = 5;

// 오늘 할 일 카드 바로 위에 붙는 "휴가 신청 승인 필요" 카드. 팀장(같은 부서 1차)·관리자(최종)에게
// 결정할 신청이 있을 때만 보이고, 항목을 누르면 휴가 승인함으로 간다.
export function LeaveApprovalCard() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const canDecide = isManager(user) || isAdmin(user);
  const [items, setItems] = useState<LeaveRequest[]>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => onLeaveApprovalsChanged(() => setVersion((v) => v + 1)), []);

  // 화면을 옮길 때마다, 승인·반려한 뒤마다 다시 읽는다
  useEffect(() => {
    if (!canDecide) return;
    let cancelled = false;
    fetchLeaveApprovals()
      .then((list) => !cancelled && setItems(list))
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, [canDecide, pathname, version]);

  if (!canDecide || items.length === 0) return null;
  const shown = items.slice(0, MAX_ITEMS);

  return (
    <aside className="today-card" aria-label="휴가 신청 승인 필요">
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
        <strong style={{ fontSize: 15, color: "var(--color-text)" }}>휴가 신청 승인 필요</strong>
        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-primary-text)", backgroundColor: "var(--color-danger)", borderRadius: 999, padding: "1px 8px" }} aria-label={`${items.length}건`}>
          {items.length}
        </span>
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {shown.map((leave) => (
          <li key={leave.id}>
            <Link
              to="/intranet/attendance/approvals"
              className="today-card-item"
              style={{ display: "flex", flexDirection: "column", gap: 1, padding: "8px 10px", borderRadius: 8, borderLeft: "3px solid var(--color-danger)", textDecoration: "none" }}
              aria-label={`${leave.requesterName} ${LEAVE_TYPE_LABEL[leave.type]} 신청 보기`}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text-muted)" }}>
                {LEAVE_TYPE_LABEL[leave.type]} {formatLeaveDays(leave.days)}
                <span style={{ marginLeft: 6, color: leave.step === "TEAM_LEAD" ? "var(--color-primary)" : "#d97706" }}>{leave.step === "TEAM_LEAD" ? "1차 승인" : "최종 승인"}</span>
              </span>
              <span style={{ fontSize: 14, fontWeight: 600, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {leave.requesterName}
                {leave.department && <span style={{ fontWeight: 500, color: "var(--color-text-muted)" }}> · {leave.department}</span>}
              </span>
              <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>{formatLeaveRange(leave)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length > MAX_ITEMS && (
        <Link to="/intranet/attendance/approvals" style={{ display: "inline-block", margin: "8px 0 0", fontSize: 12, color: "var(--color-text-muted)", textDecoration: "none" }}>
          외 {items.length - MAX_ITEMS}건 더 보기 ›
        </Link>
      )}
    </aside>
  );
}
