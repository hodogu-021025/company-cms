import { Header } from "../../components/Header";
import { panelCardStyle } from "../../styles/shared";

// 아직 기능이 없는 인트라넷 메뉴(일정·근태·결재)의 자리 표시 화면. 실제 기능이 생기면 각 페이지로 교체한다.
export function IntranetPlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ ...panelCardStyle, padding: "30px 24px" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: 22, color: "var(--color-text)" }}>{title}</h1>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{description}</p>
          <p style={{ margin: "16px 0 0", fontSize: 13, color: "var(--color-text-muted)" }}>준비 중인 기능입니다.</p>
        </div>
      </div>
    </div>
  );
}
