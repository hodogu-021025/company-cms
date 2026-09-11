import { describe, expect, it } from "vitest";
import { formatPresence } from "./messenger";

const now = new Date(2026, 8, 12, 14, 30); // 2026-09-12 14:30
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60000).toISOString();

describe("formatPresence", () => {
  it("온라인이면 접속 시각과 무관하게 온라인", () => {
    expect(formatPresence(true, ago(5000), now)).toBe("온라인");
  });

  it("24시간 안에는 몇 분·몇 시간 전으로 적는다", () => {
    expect(formatPresence(false, ago(0), now)).toBe("마지막 접속 방금 전");
    expect(formatPresence(false, ago(7), now)).toBe("마지막 접속 7분 전");
    expect(formatPresence(false, ago(3 * 60 + 20), now)).toBe("마지막 접속 3시간 전");
    expect(formatPresence(false, ago(23 * 60 + 59), now)).toBe("마지막 접속 23시간 전");
  });

  it("24시간이 지나면 날짜로 적고, 해가 다르면 연도까지 적는다", () => {
    expect(formatPresence(false, ago(24 * 60), now)).toBe("마지막 접속 9/11");
    expect(formatPresence(false, ago(40 * 24 * 60), now)).toBe("마지막 접속 8/3");
    expect(formatPresence(false, new Date(2025, 11, 31, 9, 0).toISOString(), now)).toBe("마지막 접속 2025.12.31");
  });

  it("접속 기록이 없으면 그렇다고 적는다", () => {
    expect(formatPresence(false, null, now)).toBe("접속 기록 없음");
  });
});
