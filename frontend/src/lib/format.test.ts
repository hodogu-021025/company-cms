import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "./format";

describe("formatDate / formatDateTime", () => {
  it("날짜를 2026-09-14 꼴로, 시각까지는 2026-09-14 09:05 꼴로 적는다", () => {
    expect(formatDate("2026-09-14T09:05:00")).toBe("2026-09-14");
    expect(formatDate("2026-01-03T23:59:59")).toBe("2026-01-03");
    expect(formatDateTime("2026-09-14T09:05:00")).toBe("2026-09-14 09:05");
  });

  it("잘못된 값은 빈 글자로 둔다", () => {
    expect(formatDate("not-a-date")).toBe("");
    expect(formatDateTime("")).toBe("");
  });
});
