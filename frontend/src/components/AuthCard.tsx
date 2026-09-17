import type { CSSProperties, ReactNode } from "react";

// 로그인·회원가입·아이디/비밀번호 찾기 화면이 같이 쓰는 가운데 카드
export function AuthCard({ logo, dark, title, description, children }: { logo: string; dark: boolean; title: string; description?: string; children: ReactNode }) {
  return (
    <div style={{ minHeight: "80vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 16px" }}>
      <div
        style={{
          width: "100%",
          maxWidth: 360,
          backgroundColor: "var(--color-surface)",
          border: "1px solid var(--color-border)",
          borderRadius: 16,
          boxShadow: "0 12px 32px rgba(0, 0, 0, 0.08)",
          padding: "40px 32px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <img src={logo} alt="" height={48} style={{ filter: dark ? "invert(1)" : "none" }} />
        </div>
        <h1 style={{ textAlign: "center", fontSize: 20, margin: description ? "0 0 8px" : "0 0 32px", color: "var(--color-text)" }}>{title}</h1>
        {description && <p style={{ textAlign: "center", fontSize: 13, margin: "0 0 32px", color: "var(--color-text-muted)" }}>{description}</p>}
        {children}
      </div>
    </div>
  );
}

export const primaryButtonStyle: CSSProperties = {
  width: "100%",
  marginTop: 24,
  padding: "12px",
  fontSize: 15,
  fontWeight: 600,
  color: "var(--color-primary-text)",
  backgroundColor: "var(--color-primary)",
  border: "none",
  borderRadius: 8,
  cursor: "pointer",
  boxSizing: "border-box",
};

// 입력 칸 옆에 붙는 작은 버튼 (인증코드 발송·확인)
export const sideButtonStyle: CSSProperties = {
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
};
