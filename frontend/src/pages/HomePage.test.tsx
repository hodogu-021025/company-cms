import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
// 스크롤 등장 효과는 이 테스트와 관계없어 바로 그린다
vi.mock("../components/Reveal", () => ({ Reveal: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
const auth = vi.hoisted(() => ({ user: null as null | Record<string, unknown> }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));

import { PLANS, formatPrice, shortPlanName } from "../data/plans";
import { HomePage } from "./HomePage";

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

describe("HomePage", () => {
  it("요금제 목록은 요금제 페이지와 같은 데이터로 네 플랜을 보여주고, 누르면 요금제로 간다", () => {
    renderHome();
    const rows = screen.getAllByRole("link").filter((link) => link.classList.contains("hx-plan"));
    expect(rows).toHaveLength(PLANS.length);
    PLANS.forEach((plan, i) => {
      expect(rows[i]).toHaveAttribute("href", "/pricing");
      expect(within(rows[i]).getByText(shortPlanName(plan))).toBeInTheDocument();
      expect(rows[i]).toHaveTextContent(formatPrice(plan.price));
    });
  });

  it("비로그인이면 무료로 시작하기(가입)와 도입 문의를, 로그인하면 기능 살펴보기를 권한다", () => {
    const view = renderHome();
    expect(screen.getAllByRole("link", { name: "무료로 시작하기" })[0]).toHaveAttribute("href", "/signup");
    expect(screen.getByRole("link", { name: "도입 문의하기" })).toHaveAttribute("href", "/inquiries");
    view.unmount();

    auth.user = { userId: 1, fullName: "홍길동", roles: ["ROLE_MEMBER"] };
    renderHome();
    expect(screen.queryByRole("link", { name: "무료로 시작하기" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "기능 살펴보기" })[0]).toHaveAttribute("href", "/features");
    auth.user = null;
  });

  it("칸별 애니메이션 요소는 화면에 들어오면 is-in 이 붙고 아래로 빠져나가면 떼며, 관찰자가 없으면 처음부터 붙는다", () => {
    const view = renderHome();
    // jsdom 에는 IntersectionObserver 가 없어 처음부터 최종 모습으로 보여 준다
    for (const element of view.container.querySelectorAll("[data-inview]")) expect(element).toHaveClass("is-in");
    view.unmount();

    const observed: Element[] = [];
    let notify: IntersectionObserverCallback = () => {};
    class FakeObserver {
      constructor(callback: IntersectionObserverCallback) {
        notify = callback;
      }
      observe(element: Element) {
        observed.push(element);
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    try {
      const { container } = renderHome();
      const steps = container.querySelector(".hx-steps")!;
      expect(steps).not.toHaveClass("is-in");
      expect(observed).toContain(steps);

      notify([{ target: steps, isIntersecting: true } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
      expect(steps).toHaveClass("is-in");
      expect(container.querySelector(".hx-stats")).not.toHaveClass("is-in");

      // 위로 스크롤해 화면 아래로 빠져나가면 표시를 떼어 거꾸로 풀리고, 위로 지나간 것은 그대로 둔다
      const leave = (top: number) =>
        notify([{ target: steps, isIntersecting: false, boundingClientRect: { top } } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
      leave(-400);
      expect(steps).toHaveClass("is-in");
      leave(900);
      expect(steps).not.toHaveClass("is-in");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
