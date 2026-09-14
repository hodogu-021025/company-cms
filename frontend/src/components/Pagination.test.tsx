import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "./Pagination";
import { pageFromSearch } from "../lib/paging";

describe("Pagination", () => {
  it("페이지가 하나면 아무것도 그리지 않는다", () => {
    const { container } = render(<Pagination page={0} totalPages={1} onChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("번호는 1부터 보여주고 현재 페이지를 표시한다", () => {
    render(<Pagination page={2} totalPages={4} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "4" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "3" })).toHaveAttribute("aria-current", "page");
  });

  it("번호·이전·다음을 누르면 0부터 세는 페이지 번호로 알려준다", async () => {
    const onChange = vi.fn();
    render(<Pagination page={1} totalPages={5} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "4" }));
    await userEvent.click(screen.getByRole("button", { name: "이전 페이지" }));
    await userEvent.click(screen.getByRole("button", { name: "다음 페이지" }));
    await userEvent.click(screen.getByRole("button", { name: "마지막 페이지" }));
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([3, 0, 2, 4]);
  });

  it("활성이었다가 비활성으로 돌아간 번호의 테두리가 검게(currentcolor) 남지 않는다", () => {
    // 같은 버튼이 active → inactive 로 바뀔 때 border 가 다시 기본 테두리 색으로 돌아와야 한다
    const { rerender } = render(<Pagination page={1} totalPages={3} onChange={() => {}} />);
    const two = screen.getByRole("button", { name: "2" });
    expect(two.style.border).toBe("1px solid var(--color-primary)");
    rerender(<Pagination page={2} totalPages={3} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "2" }).style.border).toBe("1px solid var(--color-border)");
  });

  it("첫 페이지에서는 이전·첫 페이지 버튼이 잠긴다", () => {
    render(<Pagination page={0} totalPages={3} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "이전 페이지" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "첫 페이지" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "다음 페이지" })).toBeEnabled();
  });

  it("페이지가 많으면 현재 페이지 주변 번호만 보여주고 나머지는 줄임표로 대신한다", () => {
    render(<Pagination page={10} totalPages={30} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "9" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "13" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "1" })).toBeNull();
    expect(screen.queryByRole("button", { name: "30" })).toBeNull();
    expect(screen.getAllByText("…")).toHaveLength(2);
  });

  it("URL 의 ?page= 는 1부터, 컴포넌트는 0부터 센다", () => {
    expect(pageFromSearch(null)).toBe(0);
    expect(pageFromSearch("1")).toBe(0);
    expect(pageFromSearch("3")).toBe(2);
    expect(pageFromSearch("0")).toBe(0);
    expect(pageFromSearch("abc")).toBe(0);
  });
});
