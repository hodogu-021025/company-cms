import { describe, expect, it } from "vitest";
import { testMinutesFor, type CareerPosting } from "./careerPostings";

const posting = { deadline: "2026-10-07" } as CareerPosting;

describe("testMinutesFor", () => {
  // 서버(AptitudeTestService.begin)와 같은 기준: 마감일 당일에는 그날 자정까지만 풀 수 있다
  it("보통은 30분이고, 마감일 당일에는 자정까지 남은 분만큼이다", () => {
    expect(testMinutesFor(posting, new Date(2026, 9, 6, 23, 50))).toBe(30);
    expect(testMinutesFor(posting, new Date(2026, 9, 7, 12, 0))).toBe(30);
    expect(testMinutesFor(posting, new Date(2026, 9, 7, 23, 45))).toBe(15);
    expect(testMinutesFor(posting, new Date(2026, 9, 7, 23, 59, 30))).toBe(1);
    expect(testMinutesFor({ ...posting, deadline: null }, new Date(2026, 9, 7, 23, 45))).toBe(30);
  });
});
