import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));

import { CareerGroupPage } from "./CareerGroupPage";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/careers/:group" element={<CareerGroupPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CareerGroupPage", () => {
  it("직군 이름과 안내를 보여주고 채용공고·지원 페이지로 이어진다", () => {
    renderAt("/careers/develop");
    expect(screen.getByRole("heading", { name: "Develop" })).toBeInTheDocument();
    expect(screen.getByText(/개발 직군입니다/)).toBeInTheDocument();
    expect(screen.getByText(/현재 진행 중인 Develop 공고가 없습니다/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "‹ 채용공고" })).toHaveAttribute("href", "/careers");
    expect(screen.getByRole("link", { name: "채용지원 안내" })).toHaveAttribute("href", "/careers/apply");
  });

  it("다른 직군도 같은 틀로 보여준다", () => {
    renderAt("/careers/business");
    expect(screen.getByRole("heading", { name: "Business" })).toBeInTheDocument();
  });

  it("없는 직군이면 안내만 보여준다", () => {
    renderAt("/careers/nope");
    expect(screen.getByText("없는 직군입니다.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "채용지원 안내" })).toBeNull();
  });
});
