// 요금제의 단일 출처. 요금제 페이지·메인 페이지 티저·AI 챗 답변이 모두 여기서 읽으므로
// 가격이나 혜택을 바꿀 때 이 파일만 고치면 된다.

export type PlanId = "free" | "lite" | "pro" | "super";

export interface Plan {
  id: PlanId;
  name: string;
  // 월간 결제 기준 월 요금(원). 0이면 무료.
  price: number;
  tagline: string;
  features: string[];
  highlighted?: boolean;
}

export const PLANS: readonly Plan[] = [
  {
    id: "free",
    name: "Free 플랜",
    price: 0,
    tagline: "가볍게 시작해보는 무료 플랜",
    features: ["실시간 데이터 분석 (기본)", "자연어 질의응답 월 10회", "자동 리포트 월 1회", "커뮤니티 지원"],
  },
  {
    id: "lite",
    name: "Lite 플랜",
    price: 9900,
    tagline: "개인 사용자를 위한 합리적인 선택",
    features: ["실시간 데이터 분석", "자연어 질의응답 월 100회", "자동 리포트 주 1회", "이메일 지원"],
  },
  {
    id: "pro",
    name: "PRO 플랜",
    price: 29900,
    tagline: "팀과 함께 쓰는 가장 인기 있는 플랜",
    features: ["실시간 데이터 분석", "자연어 질의응답 무제한", "맞춤형 자동 리포트 매일", "API 연동", "팀 협업 (최대 5명)"],
    highlighted: true,
  },
  {
    id: "super",
    name: "SUPER 플랜",
    price: 149000,
    tagline: "조직 전체를 위한 최상위 플랜",
    features: ["PRO 플랜의 모든 기능", "팀 인원 무제한", "보안 & 권한 관리", "전담 매니저 지원", "99.9% 가동률 SLA"],
  },
];

export type Billing = "monthly" | "yearly";

// 연간 결제 할인율 (0.15 = 15%)
export const YEARLY_DISCOUNT = 0.15;
export const YEARLY_DISCOUNT_PERCENT = Math.round(YEARLY_DISCOUNT * 100);

export function planById(id: PlanId): Plan {
  return PLANS.find((plan) => plan.id === id) ?? PLANS[0];
}

export function formatPrice(price: number): string {
  return price === 0 ? "무료" : `${price.toLocaleString("ko-KR")}원`;
}

// 연간 결제 시 월 환산가. 할인 뒤 100원 단위로 반올림해 보기 좋은 금액으로 맞춘다.
export function monthlyPriceFor(plan: Plan, billing: Billing): number {
  if (billing === "monthly" || plan.price === 0) return plan.price;
  return Math.round((plan.price * (1 - YEARLY_DISCOUNT)) / 100) * 100;
}
