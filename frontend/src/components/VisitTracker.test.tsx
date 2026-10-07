import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisitTracker, isStaffPath } from "./VisitTracker";

function sentPaths(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string).path);
}

describe("VisitTracker", () => {
  const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("공개 화면을 열 때마다 방문 신호를 한 번 보내고, 직원 업무 화면은 보내지 않는다", async () => {
    render(
      <MemoryRouter initialEntries={["/pricing"]}>
        <VisitTracker />
        <Link to="/about">소개</Link>
        <Link to="/intranet">인트라넷</Link>
        <Link to="/admin/users">계정 관리</Link>
      </MemoryRouter>,
    );
    expect(fetchMock).toHaveBeenCalledWith("/api/visits", expect.objectContaining({ method: "POST", keepalive: true }));

    await userEvent.click(document.querySelector('a[href="/about"]')!);
    await userEvent.click(document.querySelector('a[href="/intranet"]')!);
    await userEvent.click(document.querySelector('a[href="/admin/users"]')!);
    expect(sentPaths(fetchMock)).toEqual(["/pricing", "/about"]);
  });

  it("직원 업무 경로를 가린다", () => {
    expect(isStaffPath("/intranet")).toBe(true);
    expect(isStaffPath("/board/3")).toBe(true);
    expect(isStaffPath("/admin/stats")).toBe(true);
    expect(isStaffPath("/boards")).toBe(false);
    expect(isStaffPath("/")).toBe(false);
  });
});
