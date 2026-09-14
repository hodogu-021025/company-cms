import { apiJson } from "./client";

// 인트라넷 왼쪽 "알림" 카드 (/api/intranet/notifications, 직원 이상).
// 지금은 휴가 결정 결과(1차 승인·최종 승인·반려)가 신청자에게 쌓인다. 누르거나 "모두 읽음"을 하면 카드에서 빠진다.
export type NotificationType = "LEAVE_TEAM_APPROVED" | "LEAVE_APPROVED" | "LEAVE_REJECTED";

export interface AppNotification {
  id: number;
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
};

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

export function markAllNotificationsRead(): Promise<{ updated: number }> {
  return apiJson<{ updated: number }>("/intranet/notifications/read-all", { method: "POST" }).then(notifyChanged);
}
