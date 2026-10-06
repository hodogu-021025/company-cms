import type { CSSProperties } from "react";

// 페이지마다 복붙돼 있던 공용 스타일. 색은 전부 index.css 의 테마 변수를 쓴다.

// 폼 라벨
export const labelStyle: CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: "var(--color-text-muted)",
  marginBottom: 6,
};

// 기본 입력창 (로그인·회원가입·게시글 작성·마이페이지)
export const inputStyle: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  fontSize: 14,
  color: "var(--color-text)",
  backgroundColor: "var(--color-bg)",
  border: "1px solid var(--color-border)",
  borderRadius: 8,
  outline: "none",
  transition: "border-color 0.2s",
};

// 드롭다운 (계정 관리의 권한별 보기, 공지 카테고리 등). 입력창과 같은 테두리에 내용 너비만큼만 차지한다
export const selectStyle: CSSProperties = {
  ...inputStyle,
  width: "auto",
  padding: "8px 10px",
  cursor: "pointer",
};

// 여백이 넓은 입력창 (문의 등록·수정 폼)
export const largeInputStyle: CSSProperties = {
  ...inputStyle,
  padding: "12px 14px",
  borderRadius: 10,
};

// 내용을 담는 패널 카드 (상세·마이페이지)
export const panelCardStyle: CSSProperties = {
  padding: 24,
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
};

// 목록의 항목 카드 (<Link>에 씀)
export const linkCardStyle: CSSProperties = {
  display: "block",
  padding: "18px 20px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
  textDecoration: "none",
};

// 커서를 올리면 테두리·그림자가 바뀌는 목록 카드 (게시판)
export const hoverLinkCardStyle: CSSProperties = {
  ...linkCardStyle,
  color: "inherit",
  transition: "border-color 0.2s, box-shadow 0.2s",
};

// 목록 줄 안의 작은 동작 버튼 (취소·반려·승인 등). 색을 바꿀 때는 펼쳐서 덮어쓴다
export const smallButtonStyle: CSSProperties = {
  padding: "6px 12px",
  fontSize: 13,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

// 이메일 칸 옆 "인증코드 발송"·"확인" 버튼 (회원가입·마이페이지 이메일 변경)
export const verifyButtonStyle = {
  flexShrink: 0,
  padding: "0 14px",
  fontSize: 13,
  fontWeight: 600,
  whiteSpace: "nowrap",
  color: "var(--color-primary-text)",
  backgroundColor: "var(--color-primary)",
  border: "none",
  borderRadius: 8,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
} as const;

// 목록 머리(게시판·공지사항)의 검색창·검색·내 글·글 작성 버튼. 높이를 하나로 맞춰 한 줄에 나란히 놓인다
export const LIST_HEADER_CONTROL_HEIGHT = 40;
export const listHeaderButtonStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  boxSizing: "border-box",
  height: LIST_HEADER_CONTROL_HEIGHT,
  padding: "0 16px",
  fontSize: 14,
  fontWeight: 600,
  lineHeight: 1,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  textDecoration: "none",
  whiteSpace: "nowrap",
  cursor: "pointer",
  fontFamily: "inherit",
};
// 파란 테두리 쪽(글 작성·공지 작성)
export const listHeaderPrimaryButtonStyle: CSSProperties = {
  ...listHeaderButtonStyle,
  color: "var(--color-primary)",
  backgroundColor: "transparent",
  border: "1px solid var(--color-primary)",
};
