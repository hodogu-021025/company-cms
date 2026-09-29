import { apiJson } from "./client";

// 인트라넷 왼쪽 "알림" 카드 (/api/intranet/notifications, 직원 이상).
// 휴가 결정 결과(1차 승인·최종 승인·반려)가 신청자에게 쌓이고, 아직 열어 보지 않은 최근 공지(목록의 N 표시와 같은 기준)가
// 새 공지 / 팀 공지로 보인다. 누르거나 "모두 읽음"을 하면 카드에서 빠진다.
export type NotificationType = "LEAVE_TEAM_APPROVED" | "LEAVE_APPROVED" | "LEAVE_REJECTED" | "NOTICE" | "COMMENT" | "REPLY" | "CORRECTION_APPROVED" | "CORRECTION_REJECTED" | "OVERTIME_AUTO_ENDED";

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

// 카드에서 알림 제목과 왼쪽 띠의 색
export const NOTIFICATION_COLOR: Record<NotificationType, string> = {
  LEAVE_TEAM_APPROVED: "var(--color-primary)",
  LEAVE_APPROVED: "#16a34a",
  LEAVE_REJECTED: "var(--color-danger)",
  NOTICE: "var(--color-primary)",
  // 내 글에 댓글 / 내 댓글에 답글
  COMMENT: "#7c3aed",
  REPLY: "#7c3aed",
  // 근태 정정 요청 결과
  CORRECTION_APPROVED: "#16a34a",
  CORRECTION_REJECTED: "var(--color-danger)",
  // 자정(24:00)에 초과 근무를 자동 종료함 (초과 근무 색). 누르면 그 날짜의 정정 요청 양식이 열린다
  OVERTIME_AUTO_ENDED: "#d97706",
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
