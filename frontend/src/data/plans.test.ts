import { describe, expect, it } from "vitest";
import contract from "./planPrices.json";
import { PLANS, YEARLY_DISCOUNT, describeLimits, firstPlanWith, monthlyPriceFor, nextBillingDate, planById, priceSummary, queriesText, teamText } from "./plans";

describe("plans", () => {
  // 백엔드 PlanPricing 도 같은 파일로 검사한다 (BillingRulesTest). 한쪽만 바꾸면 요금제 화면과 실제 청구액이 달라진다
  it("가격은 백엔드와 함께 쓰는 요금표 계약(planPrices.json)과 같다", () => {
    expect(YEARLY_DISCOUNT).toBe(contract.yearlyDiscount);
    for (const plan of PLANS) {
      const key = plan.id.toUpperCase() as keyof typeof contract.monthly;
      expect(monthlyPriceFor(plan, "monthly"), `${key} 월간`).toBe(contract.monthly[key]);
      expect(monthlyPriceFor(plan, "yearly"), `${key} 연간(월)`).toBe(contract.yearlyMonthly[key]);
    }
  });

  it("요금제 페이지에 보이는 features 문구가 챗봇이 읽는 limits 와 어긋나지 않는다", () => {
    for (const plan of PLANS) {
      const text = plan.features.join(" / ");
      // "PRO 플랜의 모든 기능"처럼 상위 플랜을 통째로 물려받는 경우는 문구에 한도가 없으므로 건너뛴다
      if (plan.features.some((f) => f.includes("모든 기능"))) continue;
      expect(text, `${plan.id} 질의 횟수`).toContain(queriesText(plan));
      expect(text, `${plan.id} 리포트 주기`).toContain(plan.limits.reportCadence);
      if (plan.limits.teamSize !== null && plan.limits.teamSize > 1) expect(text, `${plan.id} 팀 인원`).toContain(teamText(plan));
      if (plan.limits.api) expect(text, `${plan.id} API`).toContain("API");
    }
  });

  it("한도 요약 문장을 만든다", () => {
    expect(describeLimits(PLANS[0])).toBe("Free — 질의 월 10회, 리포트 월 1회");
    expect(describeLimits(PLANS[2])).toBe("PRO — 질의 무제한, 리포트 매일, 팀 최대 5명");
    expect(describeLimits(PLANS[3])).toBe("SUPER — 질의 무제한, 리포트 매일, 팀 인원 무제한");
  });

  it("조건을 처음 만족하는 플랜을 찾는다", () => {
    expect(firstPlanWith((l) => l.api)?.id).toBe("pro");
    expect(firstPlanWith((l) => l.permissionControl)?.id).toBe("super");
  });

  it("연간 결제 월 환산가는 15% 할인 후 100원 단위다", () => {
    expect(monthlyPriceFor(PLANS[2], "yearly")).toBe(25400);
    expect(monthlyPriceFor(PLANS[0], "yearly")).toBe(0);
  });

  it("확인 창의 금액 한 줄: 월간은 월 금액, 연간은 월 환산가와 연 금액", () => {
    const pro = planById("pro");
    expect(priceSummary(pro, "monthly")).toBe(`월 ${pro.price.toLocaleString("ko-KR")}원`);
    const monthly = monthlyPriceFor(pro, "yearly");
    expect(priceSummary(pro, "yearly")).toBe(`월 ${monthly.toLocaleString("ko-KR")}원 (연 ${(monthly * 12).toLocaleString("ko-KR")}원)`);
  });

  it("다음 결제 예정일은 시작일에서 주기만큼 더한 오늘 뒤의 첫 날이고, 없는 날짜는 그 달 마지막 날로 맞춘다", () => {
    const today = new Date(2026, 9, 6);
    expect(nextBillingDate("2026-09-20T10:00:00", "monthly", today)).toEqual(new Date(2026, 9, 20));
    expect(nextBillingDate("2026-08-01T10:00:00", "monthly", today)).toEqual(new Date(2026, 10, 1));
    expect(nextBillingDate("2026-01-31T10:00:00", "monthly", today)).toEqual(new Date(2026, 9, 31));
    expect(nextBillingDate("2026-08-31T10:00:00", "monthly", new Date(2026, 8, 1))).toEqual(new Date(2026, 8, 30));
    expect(nextBillingDate("2025-12-01T10:00:00", "yearly", today)).toEqual(new Date(2026, 11, 1));
  });
});
