import { Header } from "../components/Header";

export function AboutPage() {
  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "40px auto" }}>
        <h1>회사 소개</h1>

        <section style={{ marginBottom: 32 }}>
          <h2>회사 개요</h2>
          {/* TODO: 실제 회사 소개 문구로 교체 */}
          <p>
            COMPANY는 고객과 임직원 모두에게 신뢰받는 서비스를 만들기 위해 노력하는 기업입니다.
            사내 인트라넷을 통해 공지사항과 문의 응대를 투명하고 신속하게 처리하고 있습니다.
          </p>
        </section>

        <section>
          <h2>핵심 가치</h2>
          <ul>
            <li>신뢰 — 고객과 임직원 모두에게 정직하고 투명한 정보를 제공합니다.</li>
            <li>신속함 — 문의와 요청에 빠르게 응답합니다.</li>
            <li>지속적인 개선 — 더 나은 서비스를 위해 끊임없이 발전합니다.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
