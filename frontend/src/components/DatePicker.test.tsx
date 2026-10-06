import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearHolidays, primeHolidays } from "../api/holidays";
import { DatePicker } from "./DatePicker";

describe("DatePicker", () => {
  beforeEach(() => {
    clearHolidays();
    primeHolidays([
      { date: "2026-09-24", name: "추석 연휴" },
      { date: "2026-09-25", name: "추석" },
      { date: "2026-09-26", name: "추석 연휴" },
    ]);
  });

  afterEach(() => clearHolidays());

  it("직접 입력하면 형식이 갖춰졌을 때만 값을 올려보낸다", async () => {
    const onChange = vi.fn();
    render(<DatePicker value="" onChange={onChange} ariaLabel="시작일" />);

    await userEvent.type(screen.getByLabelText("시작일"), "2026-09-25");

    // 타이핑 도중의 반쪽 값은 올라가지 않는다
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith("2026-09-25");
  });

  it("달력을 열면 그 달을 그리고, 날짜를 고르면 값이 된다", async () => {
    const onChange = vi.fn();
    render(<DatePicker value="2026-09-10" onChange={onChange} ariaLabel="시작일" />);

    await userEvent.click(screen.getByLabelText("시작일 달력"));
    const calendar = screen.getByRole("dialog", { name: "시작일 선택" });
    expect(screen.getByText("2026년 09월")).toBeInTheDocument();

    await userEvent.click(screen.getByLabelText("2026년 9월 25일 추석"));

    expect(onChange).toHaveBeenLastCalledWith("2026-09-25");
    expect(calendar).not.toBeInTheDocument();
  });

  it("공휴일 숫자는 빨간색이고 이름이 붙는다", async () => {
    render(<DatePicker value="2026-09-10" onChange={vi.fn()} ariaLabel="시작일" />);
    await userEvent.click(screen.getByLabelText("시작일 달력"));

    const chuseok = screen.getByLabelText("2026년 9월 25일 추석");
    expect(chuseok).toHaveAttribute("title", "추석");
    expect(chuseok).toHaveStyle({ color: "var(--color-danger)" });
    // 같은 주의 평일은 기본 색이다
    expect(screen.getByLabelText("2026년 9월 23일")).toHaveStyle({ color: "var(--color-text)" });
  });

  it("시작일보다 앞선 날짜는 고를 수 없다", async () => {
    // 값이 비면 달력은 이번 달로 열린다. 실행하는 날에 따라 달라지지 않게 오늘을 2026년 9월로 고정한다 (타이머는 그대로)
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-15T10:00:00"));
    try {
      render(<DatePicker value="" min="2026-09-20" onChange={vi.fn()} ariaLabel="종료일" />);
      await userEvent.click(screen.getByLabelText("종료일 달력"));
      await userEvent.click(screen.getByLabelText("이전 달"));
      await userEvent.click(screen.getByLabelText("다음 달"));

      expect(screen.getByLabelText("2026년 9월 19일")).toBeDisabled();
      expect(screen.getByLabelText("2026년 9월 20일")).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("지우기와 오늘 버튼이 있다", async () => {
    const onChange = vi.fn();
    render(<DatePicker value="2026-09-10" onChange={onChange} ariaLabel="시작일" />);
    await userEvent.click(screen.getByLabelText("시작일 달력"));

    await userEvent.click(screen.getByRole("button", { name: "지우기" }));
    expect(onChange).toHaveBeenLastCalledWith("");

    await userEvent.click(screen.getByLabelText("시작일 달력"));
    await userEvent.click(screen.getByRole("button", { name: "오늘" }));
    const today = new Date();
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    expect(onChange).toHaveBeenLastCalledWith(key);
  });
});
