import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../theme/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: () => {} }) }));

import { NotFoundPage } from "./NotFoundPage";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={["/somewhere", path]}>
      <Routes>
        <Route path="/somewhere" element={<p>이전 화면</p>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("NotFoundPage", () => {
  it("로고와 안내를 보여주고 홈으로 간다 (404 숫자·잘못된 주소는 없다)", () => {
    renderAt("/no-such-page");
    expect(screen.getByRole("img", { name: "STAR" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "페이지를 찾을 수 없습니다" })).toBeInTheDocument();
    expect(screen.queryByText("/no-such-page")).toBeNull();
    expect(screen.queryByText("404")).toBeNull();
    expect(screen.getByRole("link", { name: "홈으로" })).toHaveAttribute("href", "/");
  });

  it("인트라넷 경로에서는 인트라넷 홈으로 안내하고, 이전 페이지 버튼은 뒤로 간다", async () => {
    renderAt("/intranet/nothing-here");
    expect(screen.getByRole("link", { name: "인트라넷 홈으로" })).toHaveAttribute("href", "/intranet");
    await userEvent.click(screen.getByRole("button", { name: "이전 페이지" }));
    expect(await screen.findByText("이전 화면")).toBeInTheDocument();
  });
});
