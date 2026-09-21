import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));

import { CAREER_POSTINGS, careerPostingsByGroup, formatDeadline, isPostingClosed } from "../data/careerPostings";
import { CareerGroupPage } from "./CareerGroupPage";
import { CareerPostingPage } from "./CareerPostingPage";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/careers/:group" element={<CareerGroupPage />} />
        <Route path="/careers/:group/:id" element={<CareerPostingPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CareerGroupPage", () => {
  it("직군 이름·안내와 그 직군의 공고 카드를 보여주고, 카드는 상세로 이어진다", () => {
    renderAt("/careers/develop");
    expect(screen.getByRole("heading", { name: "Develop" })).toBeInTheDocument();
    expect(screen.getByText(/개발 직군입니다/)).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Develop 공고" });
    const cards = within(list).getAllByRole("link");
    expect(cards).toHaveLength(careerPostingsByGroup("develop").length);
    expect(cards[0]).toHaveAttribute("href", "/careers/develop/backend-engineer");
    expect(within(cards[0]).getByText("백엔드 개발자 (Spring Boot)")).toBeInTheDocument();
    expect(within(cards[0]).getByText("정규직")).toBeInTheDocument();
    expect(within(cards[0]).getByText("상시 채용")).toBeInTheDocument();
    expect(screen.queryByText(/공고가 없습니다/)).toBeNull();
    expect(screen.getByRole("link", { name: "‹ 채용공고" })).toHaveAttribute("href", "/careers");
    expect(screen.getByRole("link", { name: "채용지원 안내" })).toHaveAttribute("href", "/careers/apply");
  });

  it("세 직군 모두 공고가 하나 이상 있다", () => {
    for (const group of ["develop", "operate", "business"]) {
      expect(careerPostingsByGroup(group).length).toBeGreaterThan(0);
    }
    // 같은 직군 안에서 id 가 겹치지 않는다
    const keys = CAREER_POSTINGS.map((p) => `${p.group}/${p.id}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("없는 직군이면 안내만 보여준다", () => {
    renderAt("/careers/nope");
    expect(screen.getByText("없는 직군입니다.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "채용지원 안내" })).toBeNull();
  });
});

describe("CareerPostingPage", () => {
  it("공고 제목·조건·업무·요건·우대를 보여주고 지원 안내로 이어진다", () => {
    renderAt("/careers/develop/backend-engineer");
    expect(screen.getByRole("heading", { name: "백엔드 개발자 (Spring Boot)" })).toBeInTheDocument();
    expect(screen.getByText("플랫폼개발팀")).toBeInTheDocument();
    expect(screen.getByText("경력 3년 이상")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "주요 업무" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "자격 요건" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "우대 사항" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "전형 안내" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /서류 전형.*최종 합격/ })).toBeInTheDocument();
    expect(screen.getByText(/Flyway 마이그레이션/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "‹ Develop 공고" })).toHaveAttribute("href", "/careers/develop");
    expect(screen.getByRole("link", { name: "이 공고에 지원하기" })).toHaveAttribute("href", "/careers/apply");
  });

  it("없는 공고면 안내만 보여준다", () => {
    renderAt("/careers/develop/nope");
    expect(screen.getByText("없는 공고입니다.")).toBeInTheDocument();
  });
});

describe("마감 판정", () => {
  const base = CAREER_POSTINGS[0];
  it("마감일이 지나면 마감, 당일까지는 진행 중, 상시 채용은 마감되지 않는다", () => {
    const today = new Date(2026, 9, 10); // 2026-10-10
    expect(isPostingClosed({ ...base, deadline: "2026-10-09" }, today)).toBe(true);
    expect(isPostingClosed({ ...base, deadline: "2026-10-10" }, today)).toBe(false);
    expect(isPostingClosed({ ...base, deadline: null }, today)).toBe(false);
    expect(formatDeadline({ ...base, deadline: "2026-10-31" })).toBe("2026.10.31 마감");
    expect(formatDeadline({ ...base, deadline: null })).toBe("상시 채용");
  });
});
