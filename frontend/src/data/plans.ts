// 요금제의 단일 출처. 요금제 페이지·메인 페이지 티저·AI 챗 답변이 모두 여기서 읽으므로
// 가격이나 혜택을 바꿀 때 이 파일만 고치면 된다.

export type PlanId = "free" | "lite" | "pro" | "super";

// 챗봇이 "질의 몇 번까지?", "API 되나요?" 같은 질문에 답할 때 쓰는 구조화된 한도.
// 아래 features 문구와 어긋나지 않도록 plans.test.ts 가 검사한다.
export interface PlanLimits {
  // 월 자연어 질의 횟수. null 이면 무제한
  queriesPerMonth: number | null;
  reportCadence: "월 1회" | "주 1회" | "매일";
  // 팀 인원. 1 이면 개인용, null 이면 무제한
  teamSize: number | null;
  api: boolean;
  permissionControl: boolean;
}

export interface Plan {
  id: PlanId;
  name: string;
  // 월간 결제 기준 월 요금(원). 0이면 무료.
  price: number;
  tagline: string;
  features: string[];
  limits: PlanLimits;
  highlighted?: boolean;
}

export const PLANS: readonly Plan[] = [
  {
    id: "free",
    name: "Free 플랜",
    price: 0,
    tagline: "가볍게 시작해보는 무료 플랜",
    features: ["실시간 데이터 분석 (기본)", "자연어 질의응답 월 10회", "자동 리포트 월 1회", "커뮤니티 지원"],
    limits: { queriesPerMonth: 10, reportCadence: "월 1회", teamSize: 1, api: false, permissionControl: false },
  },
  {
    id: "lite",
    name: "Lite 플랜",
    price: 9900,
    tagline: "개인 사용자를 위한 합리적인 선택",
    features: ["실시간 데이터 분석", "자연어 질의응답 월 100회", "자동 리포트 주 1회", "이메일 지원"],
    limits: { queriesPerMonth: 100, reportCadence: "주 1회", teamSize: 1, api: false, permissionControl: false },
  },
  {
    id: "pro",
    name: "PRO 플랜",
    price: 29900,
    tagline: "팀과 함께 쓰는 가장 인기 있는 플랜",
    features: ["실시간 데이터 분석", "자연어 질의응답 무제한", "맞춤형 자동 리포트 매일", "API 연동", "팀 협업 (최대 5명)"],
    limits: { queriesPerMonth: null, reportCadence: "매일", teamSize: 5, api: true, permissionControl: false },
    highlighted: true,
  },
  {
    id: "super",
    name: "SUPER 플랜",
    price: 149000,
    tagline: "조직 전체를 위한 최상위 플랜",
    features: ["PRO 플랜의 모든 기능", "팀 인원 무제한", "보안 & 권한 관리", "전담 매니저 지원", "99.9% 가동률 SLA"],
    limits: { queriesPerMonth: null, reportCadence: "매일", teamSize: null, api: true, permissionControl: true },
  },
];

export type Billing = "monthly" | "yearly";

// 연간 결제 할인율 (0.15 = 15%)
export const YEARLY_DISCOUNT = 0.15;
export const YEARLY_DISCOUNT_PERCENT = Math.round(YEARLY_DISCOUNT * 100);

export function planById(id: PlanId): Plan {
  return PLANS.find((plan) => plan.id === id) ?? PLANS[0];
}

// "Free 플랜" → "Free" 처럼 문장 안에서 부르기 좋은 짧은 이름
export function shortPlanName(plan: Plan): string {
  return plan.name.replace(" 플랜", "");
}

export function formatPrice(price: number): string {
  return price === 0 ? "무료" : `${price.toLocaleString("ko-KR")}원`;
}

// 연간 결제 시 월 환산가. 할인 뒤 100원 단위로 반올림해 보기 좋은 금액으로 맞춘다.
export function monthlyPriceFor(plan: Plan, billing: Billing): number {
  if (billing === "monthly" || plan.price === 0) return plan.price;
  return Math.round((plan.price * (1 - YEARLY_DISCOUNT)) / 100) * 100;
}

// 확인 창·안내에 쓰는 결제 금액 한 줄: "월 29,900원" / "월 25,400원 (연 304,800원)"
export function priceSummary(plan: Plan, billing: Billing): string {
  const monthly = monthlyPriceFor(plan, billing);
  if (billing === "monthly" || plan.price === 0) return `월 ${formatPrice(monthly)}`;
  return `월 ${formatPrice(monthly)} (연 ${formatPrice(monthly * 12)})`;
}

// 다음 결제 예정일: 구독 시작(변경)일에서 결제 주기(1개월·12개월)만큼씩 더해 오늘 뒤의 첫 날. 데모라 실제 결제는 없다
export function nextBillingDate(subscribedAt: string, billing: Billing, today: Date = new Date()): Date {
  const start = new Date(subscribedAt);
  const step = billing === "yearly" ? 12 : 1;
  for (let months = step; ; months += step) {
    const next = new Date(start.getFullYear(), start.getMonth() + months, 1);
    // 31일에 시작했는데 다음 달이 30일까지면 그 달 마지막 날로 맞춘다
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(start.getDate(), lastDay));
    if (next > today) return next;
  }
}

export function queriesText(plan: Plan): string {
  return plan.limits.queriesPerMonth === null ? "무제한" : `월 ${plan.limits.queriesPerMonth}회`;
}

export function teamText(plan: Plan): string {
  const size = plan.limits.teamSize;
  if (size === null) return "인원 무제한";
  return size === 1 ? "개인" : `최대 ${size}명`;
}

// 챗봇 답변용 한 줄 요약: "PRO — 질의 무제한, 리포트 매일, 팀 최대 5명"
export function describeLimits(plan: Plan): string {
  const parts = [`질의 ${queriesText(plan)}`, `리포트 ${plan.limits.reportCadence}`];
  if (plan.limits.teamSize !== 1) parts.push(`팀 ${teamText(plan)}`);
  return `${shortPlanName(plan)} — ${parts.join(", ")}`;
}

// 조건을 처음 만족하는(가장 저렴한) 플랜. "API 는 어느 플랜부터?" 같은 답에 쓴다.
export function firstPlanWith(predicate: (limits: PlanLimits) => boolean): Plan | undefined {
  return PLANS.find((plan) => predicate(plan.limits));
}
