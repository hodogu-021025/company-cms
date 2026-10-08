import type { AttendanceCorrection } from "./attendance";
import type { CareerPendingSummary } from "./careers";
import { apiJson } from "./client";
import type { LeaveRequest } from "./leaves";

// 인트라넷 왼쪽 "알림" 카드 (/api/intranet/notifications, 직원 이상).
// 휴가 결정 결과(1차 승인·최종 승인·반려)가 신청자에게 쌓이고, 아직 열어 보지 않은 최근 공지(목록의 N 표시와 같은 기준)가
// 새 공지 / 팀 공지로 보인다. 누르거나 "모두 읽음"을 하면 카드에서 빠진다.
export type NotificationType = "LEAVE_TEAM_APPROVED" | "LEAVE_APPROVED" | "LEAVE_REJECTED" | "NOTICE" | "COMMENT" | "REPLY" | "CORRECTION_APPROVED" | "CORRECTION_REJECTED" | "OVERTIME_AUTO_ENDED"
  // 근무 종료 뒤 출근해 다음 날까지 퇴근하지 않은 기록을 그 근무일 24:00 으로 자동 퇴근 처리함
  | "CLOCK_OUT_AUTO_CLOSED"
  // 전자결재: 내 차례인 결재 요청 / 내 문서 최종 승인 / 반려 / 참조 문서
  | "APPROVAL_REQUESTED"
  | "APPROVAL_APPROVED"
  | "APPROVAL_REJECTED"
  | "APPROVAL_CC";

export interface AppNotification {
  // 저장된 알림의 번호. 공지 알림은 저장하지 않고 글에서 계산하므로 null 이고 postId 가 있다
  id: number | null;
  postId: number | null;
  type: NotificationType;
  title: string;
  body: string | null;
  // 누르면 이동할 화면
  link: string | null;
  createdAt: string;
}

// 카드에서 알림 제목과 왼쪽 띠의 색. 테마 토큰을 써서 어두운 테마에서도 읽히게 한다
export const NOTIFICATION_COLOR: Record<NotificationType, string> = {
  LEAVE_TEAM_APPROVED: "var(--color-primary)",
  LEAVE_APPROVED: "var(--color-success)",
  LEAVE_REJECTED: "var(--color-danger)",
  NOTICE: "var(--color-primary)",
  // 내 글에 댓글 / 내 댓글에 답글
  COMMENT: "var(--color-accent)",
  REPLY: "var(--color-accent)",
  // 근태 정정 요청 결과
  CORRECTION_APPROVED: "var(--color-success)",
  CORRECTION_REJECTED: "var(--color-danger)",
  // 자정(24:00)에 초과 근무를 자동 종료함 (초과 근무 색). 누르면 그 날짜의 정정 요청 양식이 열린다
  OVERTIME_AUTO_ENDED: "var(--color-warning)",
  // 24:00 자동 퇴근 처리 (같은 경고 색). 누르면 그 날짜의 정정 요청 양식이 열린다
  CLOCK_OUT_AUTO_CLOSED: "var(--color-warning)",
  // 전자결재
  APPROVAL_REQUESTED: "var(--color-primary)",
  APPROVAL_APPROVED: "var(--color-success)",
  APPROVAL_REJECTED: "var(--color-danger)",
  APPROVAL_CC: "var(--color-accent)",
};

// 카드가 알림을 구분하는 키 (공지 알림은 id 가 없다)
export function notificationKey(n: Pick<AppNotification, "id" | "postId">): string {
  return n.id !== null ? `n-${n.id}` : `post-${n.postId}`;
}

// 읽음 처리하면 카드가 바로 다시 읽도록 알린다
export const NOTIFICATIONS_CHANGED_EVENT = "notifications-changed";

// 알림 카드에게 "다시 읽어라"를 알린다. 채팅에서 STAR Bot 방을 읽었을 때도 부른다 (서버가 휴가 알림을 함께 읽음 처리하므로)
export function announceNotificationsChanged(): void {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}

function notifyChanged<T>(value: T): T {
  announceNotificationsChanged();
  return value;
}

export function onNotificationsChanged(listener: () => void): () => void {
  window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, listener);
  return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, listener);
}

// 읽지 않은 알림, 최신이 먼저
export function fetchNotifications(): Promise<AppNotification[]> {
  return apiJson<AppNotification[]>("/intranet/notifications");
}

// 알림 카드가 한 번에 읽는 것. 결정함·채용 요약은 서버가 팀장·관리자에게만 채운다 (직원이면 빈 목록, 채용 요약 null)
export interface AlertSummary {
  notifications: AppNotification[];
  leaveApprovals: LeaveRequest[];
  myPendingLeaves: LeaveRequest[];
  careerPending: CareerPendingSummary | null;
  correctionApprovals: AttendanceCorrection[];
  // 팀장·관리자: 결재할 차례인 결재 문서 수 (직원이면 0)
  approvalPending: number;
}

// 배지에 보일 알림 수: 처리하거나 확인할 것(결정할 휴가·결재 문서·근태 정정, 검토할 지원서, 안 읽은 알림)만 센다.
// 내 신청의 진행 현황은 세지 않는다. 알림 카드(NotificationCard)와 머리글 알림 종(IntranetAlertsBell)이 같은 기준을 쓴다
export function alertCountOf(summary: AlertSummary): number {
  return summary.leaveApprovals.length + (summary.approvalPending ?? 0) + summary.correctionApprovals.length + (summary.careerPending?.count ?? 0) + summary.notifications.length;
}

export function fetchAlertSummary(): Promise<AlertSummary> {
  return apiJson<AlertSummary>("/intranet/notifications/summary");
}

export function markNotificationRead(id: number): Promise<void> {
  return apiJson<void>(`/intranet/notifications/${id}/read`, { method: "POST" }).then(notifyChanged);
}

// 공지 알림을 눌렀을 때: 그 공지를 읽은 것으로 기록한다 (카드와 목록의 N 에서 빠진다)
export function markNoticeRead(postId: number): Promise<void> {
  return apiJson<void>(`/intranet/notifications/notice/${postId}/read`, { method: "POST" }).then(notifyChanged);
}

export function markAllNotificationsRead(): Promise<{ updated: number }> {
  return apiJson<{ updated: number }>("/intranet/notifications/read-all", { method: "POST" }).then(notifyChanged);
}
