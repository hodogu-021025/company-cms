import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyStateCard } from "./EmptyStateCard";

describe("EmptyStateCard", () => {
  it("문구를 카드 한가운데에 보여주고, 장식(로고)은 없다", () => {
    render(<EmptyStateCard>아직 답하지 못한 질문이 없습니다.</EmptyStateCard>);
    const card = screen.getByRole("status");
    expect(card).toHaveTextContent("아직 답하지 못한 질문이 없습니다.");
    expect(card.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(card.style.justifyContent).toBe("center");
  });

  it("compact 면 여백이 줄고 바탕색이 바깥 카드와 구분된다", () => {
    render(<EmptyStateCard compact>현재 알림이 없습니다.</EmptyStateCard>);
    const card = screen.getByRole("status");
    expect(card.style.minHeight).toBe("84px");
    expect(card.style.backgroundColor).toBe("var(--color-bg)");
  });
});
