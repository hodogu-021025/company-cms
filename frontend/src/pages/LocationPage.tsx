import type { CSSProperties } from "react";
import { Header } from "../components/Header";

const cardStyle: CSSProperties = {
  padding: "24px 28px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
};

export function LocationPage() {
  return (
    <div>
      <Header />
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "56px 24px 88px" }}>
        <h1 style={{ margin: "0 0 8px", fontSize: 32 }}>오시는길</h1>
        <p style={{ margin: "0 0 32px", fontSize: 15, color: "var(--color-text-muted)" }}>
          방문 전 미리 연락 주시면 안내해드리겠습니다.
        </p>

        <div style={{ ...cardStyle, marginBottom: 16, height: 280, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>[ 지도 영역 ]</span>
        </div>

        <div style={cardStyle}>
          <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "80px 1fr", rowGap: 12, fontSize: 14 }}>
            <dt style={{ color: "var(--color-text-muted)" }}>주소</dt>
            <dd style={{ margin: 0 }}>[회사 주소를 입력해주세요]</dd>
            <dt style={{ color: "var(--color-text-muted)" }}>전화</dt>
            <dd style={{ margin: 0 }}>[대표 전화번호]</dd>
            <dt style={{ color: "var(--color-text-muted)" }}>이메일</dt>
            <dd style={{ margin: 0 }}>[대표 이메일]</dd>
            <dt style={{ color: "var(--color-text-muted)" }}>운영시간</dt>
            <dd style={{ margin: 0 }}>평일 09:00 - 18:00 (주말/공휴일 휴무)</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}
