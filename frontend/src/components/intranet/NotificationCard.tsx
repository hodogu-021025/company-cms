import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LEAVE_TYPE_LABEL, formatLeaveDays, formatLeaveRange, leaveStatusLabel, onLeaveApprovalsChanged, type LeaveRequest } from "../../api/leaves";
import type { CareerPendingSummary } from "../../api/careers";
import type { AttendanceCorrection } from "../../api/attendance";
import { NOTIFICATION_COLOR, fetchAlertSummary, markAllNotificationsRead, markNoticeRead, markNotificationRead, notificationKey, onNotificationsChanged, type AppNotification } from "../../api/notifications";
import { formatDateTime } from "../../lib/format";
import { STREAM_FALLBACK_NOTIFICATION_REFRESH_MS, useStreamConnected } from "../../lib/useIntranetStream";
import { EmptyStateCard } from "../EmptyStateCard";
import { LogoLoader } from "../LogoLoader";

const MAX_ITEMS = 5;
// 화면을 옮기지 않아도 새 알림이 뜨도록 이 간격으로 다시 읽는다 (탭이 숨겨져 있으면 건너뛴다)
const REFRESH_MS = 30_000;
const APPROVALS_PATH = "/intranet/attendance/approvals";
const LEAVE_PATH = "/intranet/attendance/leave";

type Row =
  | { kind: "approval"; leave: LeaveRequest }
  | { kind: "notification"; notification: AppNotification }
  | { kind: "mine"; leave: LeaveRequest }
  // 채용 관리가 필요한 지원서(검토 대기)를 한 줄로 묶는다. 팀장은 자기 부서 직군, 관리자는 전부
  | { kind: "career"; summary: CareerPendingSummary }
  // 결정할 근태 정정 요청 (팀장: 같은 부서, 관리자: 전부) → 팀 근태 화면 아래 목록
  | { kind: "correction"; correction: AttendanceCorrection }
  // 결재할 차례인 결재 문서(기안서·지출결의서)를 한 줄로 묶는다. 알림을 읽어도 결재할 때까지 남는다 → 결재함의 결재 대기
  | { kind: "approvalDocs"; count: number };

const CAREERS_PATH = "/intranet/careers";
const APPROVAL_PENDING_PATH = "/intranet/approval?box=PENDING";
const TEAM_ATTENDANCE_PATH = "/intranet/attendance/team";

// 무엇을 고치는 요청인지 (초과 근무만 한 날은 출퇴근 없이 초과 근무 종료만)
function correctionKind(c: AttendanceCorrection): string {
  if (!c.clockIn) return "초과 근무 정정";
  return c.overtimeEnd ? "출퇴근·초과 근무 정정" : "출퇴근 정정";
}

const itemBase = {
  width: "100%",
  display: "flex",
  flexDirection: "column",
  gap: 1,
  padding: "8px 10px",
  border: "none",
  borderRadius: 8,
  background: "transparent",
  textAlign: "left",
  textDecoration: "none",
  cursor: "pointer",
  font: "inherit",
  boxSizing: "border-box",
} as const;

// 오늘 할 일 카드 바로 위에 붙는 "알림" 카드. 항상 보이고, 알림이 없으면 "현재 알림이 없습니다."라고 적는다.
//  - 팀장(같은 부서 1차)·관리자(최종): 결정할 차례인 휴가 신청 → 누르면 휴가 승인함
//  - 신청자: 내 휴가의 1차 승인·최종 승인·반려 결과 → 누르면 읽음 처리하고 내 휴가 화면으로
//  - 아직 열어 보지 않은 최근 공지(목록의 N 과 같은 기준, 새 공지 / 팀 공지) → 누르면 읽음 처리하고 그 공지로
//  - 신청자: 아직 진행 중인 내 휴가 신청의 승인 현황(팀장/관리자 승인 대기) → 누르면 내 휴가 화면으로.
//    확인해서 없애는 알림이 아니라 상태 표시라 빨간 개수 배지에는 세지 않고, 최종 결정이 나면 목록에서 빠진다
export function NotificationCard() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [approvals, setApprovals] = useState<LeaveRequest[]>([]);
  const [careerPending, setCareerPending] = useState<CareerPendingSummary | null>(null);
  const [corrections, setCorrections] = useState<AttendanceCorrection[]>([]);
  const [approvalPending, setApprovalPending] = useState(0);
  const [myPending, setMyPending] = useState<LeaveRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  // 누르거나 "모두 읽음"으로 치운 알림. 읽음 기록이 서버에 닿기 전에 다시 읽은 목록이 도착해도 되살아나지 않게 숨겨 둔다
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());

  // 승인·반려·읽음 처리 직후, 그리고 일정 간격마다 다시 읽는다.
  // 실시간 연결이 붙어 있으면 서버 신호가 같은 창 이벤트로 오므로 간격 읽기는 대비용(5분)으로만 한다
  const refreshMs = useStreamConnected() ? STREAM_FALLBACK_NOTIFICATION_REFRESH_MS : REFRESH_MS;
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const offApprovals = onLeaveApprovalsChanged(bump);
    const offNotifications = onNotificationsChanged(bump);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") bump();
    }, refreshMs);
    return () => {
      offApprovals();
      offNotifications();
      window.clearInterval(timer);
    };
  }, [refreshMs]);

  // 인트라넷 화면을 옮길 때마다 다시 읽는다. 한 번의 요청으로 알림·결정할 휴가·내 휴가 현황·채용 대기·결정할 정정을 받는다
  // (결정함·채용 요약은 서버가 팀장·관리자에게만 채우고, 부가 정보는 서버에서 못 읽어도 나머지는 온다)
  useEffect(() => {
    let cancelled = false;
    fetchAlertSummary()
      .then((summary) => {
        if (cancelled) return;
        setApprovals(summary.leaveApprovals);
        setNotifications(summary.notifications);
        setMyPending(summary.myPendingLeaves);
        setCareerPending(summary.careerPending);
        const correctionList = summary.correctionApprovals;
        setCorrections(correctionList);
        setApprovalPending(summary.approvalPending ?? 0);
        setError(false);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [pathname, version]);

  function dismiss(ids: string[]) {
    setDismissed((current) => new Set([...current, ...ids]));
  }

  // 실패하면 다시 보이게 되돌린다
  function restore(ids: string[]) {
    setDismissed((current) => new Set([...current].filter((id) => !ids.includes(id))));
    setVersion((v) => v + 1);
  }

  function open(notification: AppNotification) {
    // 누르는 즉시 카드에서 빼고, 서버 기록은 뒤에서 남긴다 (공지 알림은 그 공지의 읽음 기록)
    const key = notificationKey(notification);
    dismiss([key]);
    const mark = notification.id !== null ? markNotificationRead(notification.id) : markNoticeRead(notification.postId ?? 0);
    mark.catch(() => restore([key]));
    if (notification.link) navigate(notification.link);
  }

  function readAll() {
    const ids = (notifications ?? []).map(notificationKey);
    dismiss(ids);
    markAllNotificationsRead().catch(() => restore(ids));
  }

  const unread = (notifications ?? []).filter((n) => !dismissed.has(notificationKey(n)));
  const rows: Row[] = [
    ...approvals.map((leave) => ({ kind: "approval" as const, leave })),
    ...(approvalPending > 0 ? [{ kind: "approvalDocs" as const, count: approvalPending }] : []),
    ...corrections.map((correction) => ({ kind: "correction" as const, correction })),
    ...(careerPending && careerPending.count > 0 ? [{ kind: "career" as const, summary: careerPending }] : []),
    ...unread.map((notification) => ({ kind: "notification" as const, notification })),
    ...myPending.map((leave) => ({ kind: "mine" as const, leave })),
  ];
  // 빨간 배지: 처리하거나 확인할 것(결정할 신청·검토할 지원서·안 읽은 알림)만 센다. 내 신청 진행 현황은 세지 않는다
  const alertCount = approvals.length + approvalPending + corrections.length + (careerPending?.count ?? 0) + unread.length;
  const shown = rows.slice(0, MAX_ITEMS);
  const hidden = rows.slice(MAX_ITEMS);
  const loading = notifications === null && !error;

  return (
    <aside className="today-card" aria-label="알림">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <strong style={{ fontSize: 15, color: "var(--color-text)" }}>알림</strong>
          {alertCount > 0 && (
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-primary-text)", backgroundColor: "var(--color-danger)", borderRadius: 999, padding: "1px 8px" }} aria-label={`${alertCount}건`}>
              {alertCount}
            </span>
          )}
        </span>
        {unread.length > 0 && (
          <button type="button" onClick={readAll} style={{ padding: 0, border: "none", background: "transparent", fontSize: 12, color: "var(--color-text-muted)", cursor: "pointer", font: "inherit" }}>
            모두 읽음
          </button>
        )}
      </div>

      {loading && <LogoLoader size={20} label="알림 불러오는 중" style={{ padding: "6px 0" }} />}
      {error && <p style={emptyStyle}>알림을 불러오지 못했습니다.</p>}
      {!loading && !error && rows.length === 0 && <EmptyStateCard compact>현재 알림이 없습니다.</EmptyStateCard>}

      {!error && shown.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {shown.map((row) =>
            row.kind === "approval" ? (
              <li key={`leave-${row.leave.id}`}>
                <Link
                  to={APPROVALS_PATH}
                  className="today-card-item"
                  style={{ ...itemBase, borderLeft: "3px solid var(--color-danger)" }}
                  aria-label={`${row.leave.requesterName} ${LEAVE_TYPE_LABEL[row.leave.type]} 신청 보기`}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-danger)" }}>
                    휴가 승인 필요
                    <span style={{ marginLeft: 6, color: row.leave.step === "TEAM_LEAD" ? "var(--color-primary)" : "#d97706" }}>{row.leave.step === "TEAM_LEAD" ? "1차 승인" : "최종 승인"}</span>
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {row.leave.requesterName}
                    {row.leave.department && <span style={{ fontWeight: 500, color: "var(--color-text-muted)" }}> · {row.leave.department}</span>}
                  </span>
                  <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>
                    {LEAVE_TYPE_LABEL[row.leave.type]} {formatLeaveDays(row.leave.days)} · {formatLeaveRange(row.leave)}
                  </span>
                </Link>
              </li>
            ) : row.kind === "correction" ? (
              <li key={`correction-${row.correction.id}`}>
                <Link
                  to={TEAM_ATTENDANCE_PATH}
                  className="today-card-item"
                  style={{ ...itemBase, borderLeft: "3px solid var(--color-danger)" }}
                  aria-label={`${row.correction.requesterName} 근태 정정 요청 보기`}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-danger)" }}>근태 정정 승인 필요</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {row.correction.requesterName}
                    {row.correction.department && <span style={{ fontWeight: 500, color: "var(--color-text-muted)" }}> · {row.correction.department}</span>}
                  </span>
                  <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>{row.correction.workDate.replaceAll("-", ".")} {correctionKind(row.correction)}</span>
                </Link>
              </li>
            ) : row.kind === "approvalDocs" ? (
              <li key="approval-docs-pending">
                <Link to={APPROVAL_PENDING_PATH} className="today-card-item" style={{ ...itemBase, borderLeft: "3px solid var(--color-danger)" }} aria-label={`결재 대기 문서 ${row.count}건 보기`}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-danger)" }}>결재 필요</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--color-text)" }}>결재 대기 문서 {row.count}건</span>
                  <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>기안서·지출결의서 · 결재함에서 승인·반려</span>
                </Link>
              </li>
            ) : row.kind === "career" ? (
              <li key="career-pending">
                <Link to={CAREERS_PATH} className="today-card-item" style={{ ...itemBase, borderLeft: "3px solid var(--color-danger)" }} aria-label={`검토 대기 지원서 ${row.summary.count}건 보기`}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-danger)" }}>채용 관리 필요</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--color-text)" }}>검토 대기 지원서 {row.summary.count}건</span>
                  {row.summary.latestApplicantName && (
                    <span style={{ fontSize: 11, color: "var(--color-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {row.summary.latestApplicantName} · {row.summary.latestPostingTitle}
                      {row.summary.count > 1 && ` 외 ${row.summary.count - 1}건`}
                    </span>
                  )}
                </Link>
              </li>
            ) : row.kind === "mine" ? (
              <li key={`mine-${row.leave.id}`}>
                <Link
                  to={LEAVE_PATH}
                  className="today-card-item"
                  style={{ ...itemBase, borderLeft: "3px solid #d97706" }}
                  aria-label={`내 ${LEAVE_TYPE_LABEL[row.leave.type]} 신청 현황 보기`}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text-muted)" }}>
                    내 휴가 신청
                    <span style={{ marginLeft: 6, color: "#d97706" }}>{leaveStatusLabel(row.leave)}</span>
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text)" }}>
                    {LEAVE_TYPE_LABEL[row.leave.type]} {formatLeaveDays(row.leave.days)} · {formatLeaveRange(row.leave)}
                  </span>
                  {row.leave.teamLeadName && (
                    <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>팀장 승인 완료 · {row.leave.teamLeadName}</span>
                  )}
                </Link>
              </li>
            ) : (
              <li key={notificationKey(row.notification)}>
                <button
                  type="button"
                  onClick={() => open(row.notification)}
                  className="today-card-item"
                  style={{ ...itemBase, borderLeft: `3px solid ${NOTIFICATION_COLOR[row.notification.type]}` }}
                  aria-label={`${row.notification.title} 알림 열기`}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: NOTIFICATION_COLOR[row.notification.type] }}>{row.notification.title}</span>
                  {row.notification.body && (
                    <span style={{ fontSize: 13, color: "var(--color-text)", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{row.notification.body}</span>
                  )}
                  <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>{formatDateTime(row.notification.createdAt)}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      )}

      {!error && hidden.length > 0 && (
        <Link
          to={hidden.some((row) => row.kind !== "approval") ? LEAVE_PATH : APPROVALS_PATH}
          style={{ display: "inline-block", margin: "8px 0 0", fontSize: 12, color: "var(--color-text-muted)", textDecoration: "none" }}
        >
          외 {hidden.length}건 더 보기 ›
        </Link>
      )}
    </aside>
  );
}

const emptyStyle = { margin: 0, fontSize: 13, color: "var(--color-text-muted)" } as const;
