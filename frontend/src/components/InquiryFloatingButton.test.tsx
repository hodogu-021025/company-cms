import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_MEMBER"] } as { userId: number; username: string; roles: string[] } | null }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));

const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("../api/client", () => ({ apiJson: client.apiJson }));

import { InquiryFloatingButton } from "./InquiryFloatingButton";
import { resetCompletedInquiriesCache } from "./inquiryBadgeCache";

function GoTo({ path }: { path: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(path)}>
      go {path}
    </button>
  );
}

function renderAt(path: string, ...others: string[]) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <InquiryFloatingButton />
      {others.map((p) => (
        <GoTo key={p} path={p} />
      ))}
      <Routes>
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("InquiryFloatingButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCompletedInquiriesCache();
    auth.user = { userId: 1, username: "me", roles: ["ROLE_MEMBER"] };
    client.apiJson.mockResolvedValue([{ id: 7 }, { id: 8 }]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("확인하지 않은 답변 완료 건수를 배지로 띄우고, 화면을 옮겨도 기억한 목록을 써서 다시 읽지 않는다", async () => {
    const user = (await import("@testing-library/user-event")).default;
    renderAt("/", "/features", "/pricing");
    expect(await screen.findByRole("link", { name: "새 답변 2건 — My 문의 보기" })).toHaveAttribute("href", "/inquiries/history");
    expect(client.apiJson).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "go /features" }));
    await user.click(screen.getByRole("button", { name: "go /pricing" }));
    expect(screen.getByRole("link", { name: "새 답변 2건 — My 문의 보기" })).toBeInTheDocument();
    expect(client.apiJson).toHaveBeenCalledTimes(1);
  });

  it("기억한 지 5분이 지나면 다시 읽는다", async () => {
    vi.useFakeTimers();
    const first = renderAt("/");
    await vi.advanceTimersByTimeAsync(0);
    expect(client.apiJson).toHaveBeenCalledTimes(1);
    first.unmount();

    await vi.advanceTimersByTimeAsync(5 * 60_000 + 1);
    renderAt("/features");
    await vi.advanceTimersByTimeAsync(0);
    expect(client.apiJson).toHaveBeenCalledTimes(2);
  });

  it("문의 화면에서는 기억한 목록이 있어도 바로 다시 읽고, 목록을 보면 확인한 것으로 기록해 배지가 사라진다", async () => {
    const user = (await import("@testing-library/user-event")).default;
    renderAt("/", "/inquiries/history", "/features");
    await screen.findByRole("link", { name: "새 답변 2건 — My 문의 보기" });

    await user.click(screen.getByRole("button", { name: "go /inquiries/history" }));
    await waitFor(() => expect(client.apiJson).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("link", { name: "문의" })).toHaveAttribute("href", "/inquiries");
    expect(JSON.parse(localStorage.getItem("seenAnsweredInquiries:1") ?? "[]")).toEqual([7, 8]);

    // 다른 화면으로 돌아가도 확인한 건은 세지 않는다
    await user.click(screen.getByRole("button", { name: "go /features" }));
    expect(screen.getByRole("link", { name: "문의" })).toBeInTheDocument();
  });

  it("인트라넷 화면에서는 버튼을 그리지 않고 서버도 부르지 않는다", async () => {
    renderAt("/intranet");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole("link")).toBeNull();
    expect(client.apiJson).not.toHaveBeenCalled();
  });

  it("다른 계정으로 바뀌면 그 사람 것을 새로 읽는다", async () => {
    const first = renderAt("/");
    await screen.findByRole("link", { name: "새 답변 2건 — My 문의 보기" });
    first.unmount();

    auth.user = { userId: 2, username: "other", roles: ["ROLE_MEMBER"] };
    client.apiJson.mockResolvedValue([]);
    renderAt("/");
    expect(await screen.findByRole("link", { name: "문의" })).toBeInTheDocument();
    expect(client.apiJson).toHaveBeenCalledTimes(2);
  });
});
