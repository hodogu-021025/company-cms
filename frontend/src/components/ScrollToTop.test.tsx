import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScrollToTop } from "./ScrollToTop";

function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Link to="/pricing">플랜 비교하기</Link>} />
        <Route path="/pricing" element={<Link to="/">홈</Link>} />
      </Routes>
    </>
  );
}

describe("ScrollToTop", () => {
  afterEach(() => vi.restoreAllMocks());

  it("링크로 페이지를 옮기면 맨 위로 올린다", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>,
    );
    scrollTo.mockClear();
    await userEvent.click(screen.getByRole("link", { name: "플랜 비교하기" }));
    expect(screen.getByRole("link", { name: "홈" })).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});
