import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Reveal } from "./Reveal";

let notify: IntersectionObserverCallback = () => {};
class FakeObserver {
  constructor(callback: IntersectionObserverCallback) {
    notify = callback;
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

function fire(isIntersecting: boolean, top: number) {
  act(() => notify([{ isIntersecting, boundingClientRect: { top } } as unknown as IntersectionObserverEntry], {} as IntersectionObserver));
}

describe("Reveal", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("화면에 들어오면 나타나고, 기본은 한 번 나타나면 그대로 둔다", () => {
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const { container } = render(<Reveal>내용</Reveal>);
    const box = container.firstElementChild!;
    expect(box).not.toHaveClass("is-visible");
    fire(true, 300);
    expect(box).toHaveClass("is-visible");
    fire(false, 900);
    expect(box).toHaveClass("is-visible");
  });

  it("replay 면 화면 아래로 빠져나갈 때 거꾸로 풀리고, 위로 지나간 것은 그대로 둔다", () => {
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const { container } = render(<Reveal replay>내용</Reveal>);
    const box = container.firstElementChild!;
    fire(true, 300);
    expect(box).toHaveClass("is-visible");
    fire(false, -500);
    expect(box).toHaveClass("is-visible");
    fire(false, 900);
    expect(box).not.toHaveClass("is-visible");
    fire(true, 600);
    expect(box).toHaveClass("is-visible");
  });
});
