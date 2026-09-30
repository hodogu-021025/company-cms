import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ user: { userId: 1, fullName: "김팀장", roles: ["ROLE_EMPLOYEE", "ROLE_MANAGER"] }, loading: false }),
}));
vi.mock("../theme/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: () => {} }) }));
vi.mock("./AdminMenu", () => ({ AdminMenu: () => null }));

import { Header } from "./Header";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Header />
    </MemoryRouter>,
  );
}

describe("Header", () => {
  it("지금 주소의 메뉴를 선택 중으로 표시하고, 세부 메뉴는 가장 길게 맞는 것 하나만 표시한다", () => {
    const { container } = renderAt("/intranet/attendance/team");
    const nav = container.querySelector("nav")!;
    const current = within(nav).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
    // 상단 메뉴 '근태'와 그 아래 '팀 근태' (출퇴근 기록 /intranet/attendance 는 아니다)
    expect(current.map((link) => link.textContent)).toEqual(["근태", "팀 근태"]);
    // 근태 세부 메뉴는 팀 근태가 맨 위 (팀장·관리자에게만 보인다)
    const attendanceLinks = within(nav).getAllByRole("link").map((link) => link.textContent);
    const start = attendanceLinks.indexOf("팀 근태");
    expect(attendanceLinks.slice(start, start + 4)).toEqual(["팀 근태", "출퇴근 기록", "휴가 신청", "휴가 승인"]);
  });

  it("선택 중인 메뉴의 세부 메뉴를 헤더 아래 띠로 펼쳐 두고, 세부 메뉴가 하나뿐이면 띠를 두지 않는다", () => {
    const view = renderAt("/intranet/attendance/leave");
    const bar = screen.getByRole("navigation", { name: "근태 세부 메뉴" });
    expect(within(bar).getAllByRole("link").map((link) => link.textContent)).toEqual(["팀 근태", "출퇴근 기록", "휴가 신청", "휴가 승인"]);
    expect(within(bar).getByRole("link", { name: "휴가 신청" })).toHaveAttribute("aria-current", "page");
    expect(within(bar).getByRole("link", { name: "팀 근태" })).not.toHaveAttribute("aria-current");
    view.unmount();

    // 일정은 세부 메뉴가 일정표 하나뿐이다
    renderAt("/intranet/schedule");
    expect(screen.queryByRole("navigation", { name: /세부 메뉴$/ })).toBeNull();
  });

  it("공지의 세부 메뉴는 전체 공지와 팀 공지이고, 주소의 범위(?scope=team)에 맞는 쪽을 선택 중으로 표시한다", () => {
    const view = renderAt("/intranet/notices");
    let nav = view.container.querySelector("nav")!;
    expect(within(nav).getByRole("link", { name: "전체 공지" })).toHaveAttribute("href", "/intranet/notices");
    expect(within(nav).getByRole("link", { name: "팀 공지" })).toHaveAttribute("href", "/intranet/notices?scope=team");
    expect(within(nav).getByRole("link", { name: "전체 공지" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "팀 공지" })).not.toHaveAttribute("aria-current");
    view.unmount();

    nav = renderAt("/intranet/notices?scope=team&team=개발팀").container.querySelector("nav")!;
    expect(within(nav).getByRole("link", { name: "공지" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "팀 공지" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "전체 공지" })).not.toHaveAttribute("aria-current");
  });

  it("공개 사이트 헤더에는 선택 표시와 세부 메뉴 띠가 없다 (인트라넷 헤더만 바뀐다)", () => {
    const { container } = renderAt("/about/location");
    const nav = container.querySelector("nav")!;
    expect(within(nav).getByRole("link", { name: "소개" })).not.toHaveAttribute("aria-current");
    expect(within(nav).getAllByRole("link").filter((link) => link.hasAttribute("aria-current"))).toEqual([]);
    expect(screen.queryByRole("navigation", { name: /세부 메뉴$/ })).toBeNull();
  });

  it("글 상세처럼 세부 메뉴 아래 주소에서도 그 메뉴를 선택 중으로 본다", () => {
    const { container } = renderAt("/board/12");
    const nav = container.querySelector("nav")!;
    expect(within(nav).getByRole("link", { name: "게시판" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "근태" })).not.toHaveAttribute("aria-current");
    expect(screen.getAllByRole("link", { name: "전체 글" })[0]).toHaveAttribute("aria-current", "page");
  });
});
