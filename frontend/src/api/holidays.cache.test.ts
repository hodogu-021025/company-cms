import { afterEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("./client", () => client);

import { clearHolidays, forgetHolidays, holidayName, loadHolidays } from "./holidays";

afterEach(() => clearHolidays());

describe("공휴일 캐시", () => {
  it("받는 도중에 비우면(공휴일 관리에서 고침) 늦게 온 옛 응답은 쓰지 않고, 다시 받은 값을 쓴다", async () => {
    let resolveOld: (list: { date: string; name: string }[]) => void = () => {};
    client.apiJson.mockImplementationOnce(() => new Promise((resolve) => (resolveOld = resolve)));
    const old = loadHolidays(2026);

    forgetHolidays(2026);
    resolveOld([{ date: "2026-09-25", name: "옛 이름" }]);
    await old;
    expect(holidayName("2026-09-25")).toBeNull();

    client.apiJson.mockResolvedValueOnce([{ date: "2026-09-25", name: "추석" }]);
    await loadHolidays(2026);
    expect(holidayName("2026-09-25")).toBe("추석");
  });
});
