import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BACKEND_FEATURES } from "./backendFeatures";
import { FeatureWindow } from "./FeatureWindow";

describe("FeatureWindow", () => {
  it("요약·기능 항목을 보여주고 닫기 버튼이 동작한다", async () => {
    const onClose = vi.fn();
    const story = BACKEND_FEATURES["Spring Security"];
    render(<FeatureWindow title="Spring Security" story={story} onClose={onClose} />);

    expect(screen.getByText(story.context)).toBeInTheDocument();
    expect(screen.getByText(story.summary)).toBeInTheDocument();
    for (const feature of story.features) {
      expect(screen.getByText(feature.title)).toBeInTheDocument();
      expect(screen.getByText(feature.desc)).toBeInTheDocument();
    }

    await userEvent.click(screen.getByRole("button", { name: "설명 창 닫기" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closing 이면 역순 닫힘 클래스가 붙고, 상단바 애니메이션이 끝나면 onClosed 를 부른다", () => {
    const onClosed = vi.fn();
    const { container } = render(<FeatureWindow title="Flyway" story={BACKEND_FEATURES["Flyway"]} closing onClose={() => {}} onClosed={onClosed} />);

    const bar = container.querySelector(".about-code-bar")!;
    const body = container.querySelector(".about-code-body")!;
    expect(bar.classList.contains("is-closing")).toBe(true);
    expect(body.classList.contains("is-closing")).toBe(true);

    // jsdom 에는 CSS animation 이 없어 React 가 'animationend' 대신 'webkitAnimationEnd' 를 듣는 경우가 있다.
    // 둘 다 쏘되 React 는 그중 하나만 받으므로 호출 횟수는 정확히 1이어야 한다.
    const endEvents = (el: Element) => {
      fireEvent.animationEnd(el);
      fireEvent(el, new Event("webkitAnimationEnd", { bubbles: true }));
    };
    endEvents(body);
    expect(onClosed).not.toHaveBeenCalled();
    endEvents(bar);
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("모든 백엔드 설명이 오류 없이 렌더링된다", () => {
    for (const [name, story] of Object.entries(BACKEND_FEATURES)) {
      const { unmount } = render(<FeatureWindow title={name} story={story} onClose={() => {}} />);
      expect(screen.getByRole("region", { name: `${name} 설명` })).toBeInTheDocument();
      unmount();
    }
  });
});
