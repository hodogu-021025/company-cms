import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Header } from "../components/Header";

const cardStyle: CSSProperties = {
  padding: "28px 24px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
};

interface Feature {
  title: string;
  description: string;
  icon: string;
}

const FEATURES: Feature[] = [
  {
    title: "실시간 데이터 분석",
    description: "쌓인 데이터를 실시간으로 분석해 의사결정에 필요한 인사이트를 바로 제공합니다.",
    icon: "📊",
  },
  {
    title: "맞춤형 자동 리포트",
    description: "매일/매주 원하는 주기로 업무에 필요한 리포트를 AI가 자동으로 작성합니다.",
    icon: "📝",
  },
  {
    title: "자연어 질의응답",
    description: "복잡한 쿼리 없이 궁금한 걸 말로 물어보면 AI가 데이터를 찾아 답해드립니다.",
    icon: "💬",
  },
  {
    title: "API 연동",
    description: "기존에 쓰던 도구들과 API로 손쉽게 연결해서 워크플로우를 그대로 이어갈 수 있습니다.",
    icon: "🔗",
  },
  {
    title: "팀 협업",
    description: "분석 결과와 리포트를 팀원들과 실시간으로 공유하고 함께 검토할 수 있습니다.",
    icon: "🤝",
  },
  {
    title: "보안 & 권한 관리",
    description: "역할별로 접근 권한을 세밀하게 나눠서 민감한 데이터도 안심하고 다룰 수 있습니다.",
    icon: "🔒",
  },
];

export function FeaturesPage() {
  return (
    <div>
      <Header />
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "56px 24px 88px" }}>
        <div style={{ textAlign: "center", marginBottom: 48 }}>
          <h1 style={{ margin: "0 0 12px", fontSize: 32 }}>상세기능</h1>
          <p style={{ margin: 0, fontSize: 15, color: "var(--color-text-muted)" }}>
            우리 AI가 실제로 어떤 일을 해내는지 살펴보세요.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
          {FEATURES.map((feature) => (
            <div key={feature.title} style={cardStyle}>
              <div style={{ fontSize: 28, marginBottom: 14 }}>{feature.icon}</div>
              <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>{feature.title}</h2>
              <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-muted)", lineHeight: 1.6 }}>
                {feature.description}
              </p>
            </div>
          ))}
        </div>

        <div style={{ textAlign: "center", marginTop: 48 }}>
          <Link
            to="/pricing"
            style={{
              display: "inline-block",
              padding: "12px 28px",
              fontSize: 15,
              fontWeight: 600,
              color: "var(--color-primary-text)",
              backgroundColor: "var(--color-primary)",
              borderRadius: 8,
              textDecoration: "none",
            }}
          >
            요금제 보러가기
          </Link>
        </div>
      </div>
    </div>
  );
}
