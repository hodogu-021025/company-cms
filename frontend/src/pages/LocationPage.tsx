import { useState, type CSSProperties } from "react";
import { Header } from "../components/Header";
import { LocationMap } from "../components/LocationMap";

// 오시는 길에 표시할 정보. 바뀌면 여기만 고친다.
const OFFICE = {
  name: "STAR",
  address: "서울 강남구 테헤란로70길 12",
  detail: "9층 쌍용교육센터",
  phone: "010-7527-3383",
  email: "tony1424@naver.com",
  hours: "평일 09:00 - 18:00 (주말/공휴일 휴무)",
};

const cardStyle: CSSProperties = {
  padding: "24px 28px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
};

const linkButtonStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "8px 14px",
  fontSize: 13,
  fontWeight: 600,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  textDecoration: "none",
  cursor: "pointer",
};

export function LocationPage() {
  const [copied, setCopied] = useState(false);
  const fullAddress = `${OFFICE.address} ${OFFICE.detail}`;
  const encoded = encodeURIComponent(OFFICE.address);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(fullAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // 클립보드 권한이 없는 환경에서는 조용히 넘어간다 (주소는 화면에 그대로 보인다).
    }
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "56px 24px 88px" }}>
        <h1 style={{ margin: "0 0 8px", fontSize: 32 }}>오시는길</h1>
        <p style={{ margin: "0 0 32px", fontSize: 15, color: "var(--color-text-muted)" }}>
          방문 전 미리 연락 주시면 안내해드리겠습니다.
        </p>

        <LocationMap address={OFFICE.address} label={OFFICE.name} height={320} style={{ marginBottom: 12 }} />

        {/* 외부 지도 앱으로 이어가는 버튼들: 모바일에서는 앱이 바로 열린다 */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
          <a href={`https://map.kakao.com/link/search/${encoded}`} target="_blank" rel="noreferrer" style={linkButtonStyle}>
            카카오맵에서 보기
          </a>
          <a href={`https://map.naver.com/v5/search/${encoded}`} target="_blank" rel="noreferrer" style={linkButtonStyle}>
            네이버 지도에서 보기
          </a>
          <button type="button" onClick={copyAddress} style={linkButtonStyle}>
            {copied ? "복사됨 ✓" : "주소 복사"}
          </button>
        </div>

        <div style={cardStyle}>
          <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "80px 1fr", rowGap: 12, fontSize: 14 }}>
            <dt style={{ color: "var(--color-text-muted)" }}>주소</dt>
            <dd style={{ margin: 0 }}>{fullAddress}</dd>
            <dt style={{ color: "var(--color-text-muted)" }}>전화</dt>
            <dd style={{ margin: 0 }}>
              <a href={`tel:${OFFICE.phone.replace(/-/g, "")}`} style={{ color: "inherit", textDecoration: "none" }}>
                {OFFICE.phone}
              </a>
            </dd>
            <dt style={{ color: "var(--color-text-muted)" }}>이메일</dt>
            <dd style={{ margin: 0 }}>
              <a href={`mailto:${OFFICE.email}`} style={{ color: "inherit", textDecoration: "none" }}>
                {OFFICE.email}
              </a>
            </dd>
            <dt style={{ color: "var(--color-text-muted)" }}>운영시간</dt>
            <dd style={{ margin: 0 }}>{OFFICE.hours}</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}
