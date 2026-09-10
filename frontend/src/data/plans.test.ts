import { describe, expect, it } from "vitest";
import { PLANS, describeLimits, firstPlanWith, monthlyPriceFor, queriesText, teamText } from "./plans";

describe("plans", () => {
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
});
