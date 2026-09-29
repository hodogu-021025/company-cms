import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
const api = vi.hoisted(() => ({ fetchAdminHolidays: vi.fn(), saveHoliday: vi.fn(), deleteHoliday: vi.fn(), importHolidays: vi.fn() }));
vi.mock("../../api/holidays", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/holidays")>();
  // 달력의 공휴일 표시는 이 테스트와 관계없어 서버를 부르지 않게 한다
  return { ...actual, ...api, useHolidays: () => undefined };
});

import { HolidayAdminPage } from "./HolidayAdminPage";

const thisYear = new Date().getFullYear();

function yearData(apiConfigured: boolean) {
  return {
    year: thisYear,
    apiConfigured,
    holidays: [
      { date: `${thisYear}-01-01`, name: "신정", source: "MANUAL" },
      { date: `${thisYear}-12-25`, name: "성탄절", source: "API" },
    ],
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <HolidayAdminPage />
    </MemoryRouter>,
  );
}

describe("HolidayAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchAdminHolidays.mockResolvedValue(yearData(false));
    api.saveHoliday.mockResolvedValue({ date: `${thisYear}-04-10`, name: "창립기념일", source: "MANUAL" });
    api.deleteHoliday.mockResolvedValue(undefined);
    api.importHolidays.mockResolvedValue({ changed: 3 });
  });

  it("올해 공휴일을 표로 보여주고, 인증키가 없으면 가져오기를 막고 직접 넣으라고 안내한다", async () => {
    renderPage();
    const table = await screen.findByRole("table");
    expect(api.fetchAdminHolidays).toHaveBeenCalledWith(thisYear);
    expect(within(table).getByText("신정")).toBeInTheDocument();
    expect(within(table).getByText("직접 입력")).toBeInTheDocument();
    expect(within(table).getByText("공공데이터")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${thisYear}년 가져오기` })).toBeDisabled();
    expect(screen.getByText(/새해 공휴일은 직접 넣어 주세요/)).toBeInTheDocument();

    // 해를 옮기면 그 해를 읽는다
    await userEvent.click(screen.getByRole("button", { name: "다음 해" }));
    await waitFor(() => expect(api.fetchAdminHolidays).toHaveBeenLastCalledWith(thisYear + 1));
  });

  it("날짜와 이름을 넣어 추가하고, 빼기는 확인 뒤에 한다", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    await screen.findByRole("table");
    const form = screen.getByRole("form", { name: "공휴일 추가" });
    await userEvent.type(within(form).getByLabelText("공휴일 날짜"), `${thisYear}-04-10`);
    await userEvent.type(within(form).getByLabelText("이름"), "창립기념일");
    await userEvent.click(within(form).getByRole("button", { name: "추가" }));
    await waitFor(() => expect(api.saveHoliday).toHaveBeenCalledWith(`${thisYear}-04-10`, "창립기념일"));

    await userEvent.click(screen.getByRole("button", { name: `${thisYear}-12-25 성탄절 빼기` }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("다시 근무일로 계산됩니다"));
    await waitFor(() => expect(api.deleteHoliday).toHaveBeenCalledWith(`${thisYear}-12-25`));
  });

  it("인증키가 있으면 공공데이터포털에서 가져오고 결과를 알려준다", async () => {
    api.fetchAdminHolidays.mockResolvedValue(yearData(true));
    renderPage();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: `${thisYear}년 가져오기` }));
    await waitFor(() => expect(api.importHolidays).toHaveBeenCalledWith(thisYear));
    expect(await screen.findByRole("status")).toHaveTextContent(`${thisYear}년 공휴일 3건을 새로 넣거나 고쳤습니다.`);
  });
});
