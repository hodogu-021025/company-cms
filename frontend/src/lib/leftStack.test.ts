import { describe, expect, it } from "vitest";
import { STACK_MAX_WIDTH, STACK_MIN_WIDTH, stackFits, stackWidthFor } from "./leftStack";

describe("stackFits", () => {
  it("최소 너비(272px)와 양쪽 20px 간격이 들어갈 때만 보인다", () => {
    expect(stackFits(312)).toBe(true);
    expect(stackFits(311)).toBe(false);
  });
});

describe("stackWidthFor", () => {
  it("본문 시작점까지 왼쪽 여백과 같은 간격(20px)만 남기고 채운다", () => {
    // 1910px 화면의 인트라넷 메인: 본문(960px)의 카드가 499px 에서 시작한다
    expect(stackWidthFor(499)).toBe(459);
    expect(stackWidthFor(400.6)).toBe(360);
  });

  it("좁으면 기존 최소 너비, 아주 넓으면 최대 너비에서 멈춘다", () => {
    expect(stackWidthFor(250)).toBe(STACK_MIN_WIDTH);
    expect(stackWidthFor(1200)).toBe(STACK_MAX_WIDTH);
  });
});
