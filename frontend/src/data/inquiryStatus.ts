import type { InquiryStatus } from "../api/types";

// 문의 상태 표시(문의 목록·내역·상세·관리 페이지 공용)
export const INQUIRY_STATUS_LABEL: Record<InquiryStatus, string> = {
  PENDING: "대기중",
  COMPLETED: "완료",
};

export const INQUIRY_STATUS_COLOR: Record<InquiryStatus, string> = {
  PENDING: "var(--color-danger)",
  COMPLETED: "var(--color-text-muted)",
};
