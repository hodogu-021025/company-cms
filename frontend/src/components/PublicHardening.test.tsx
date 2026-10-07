import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadWithReload } from "../lib/lazyRetry";
import { readStorage, removeStorage, writeStorage } from "../lib/safeStorage";
import { ThemeProvider } from "../theme/ThemeProvider";
import { ErrorBoundary } from "./ErrorBoundary";
import { PageTitle, titleFor } from "./PageTitle";

// 공개 페이지 점검(흰 화면 방지·페이지 제목)에서 넣은 것들
describe("페이지 제목", () => {
  it("경로마다 '이름 · STAR' 제목을 붙이고, 구체적인 경로를 먼저 본다", () => {
    expect(titleFor("/")).toBe("STAR — AI 데이터 분석 플랫폼");
    expect(titleFor("/pricing")).toBe("요금제 · STAR");
    expect(titleFor("/pricing/checkout")).toBe("결제하기 · STAR");
    expect(titleFor("/careers/applications")).toBe("지원 현황 · STAR");
    expect(titleFor("/careers/develop/3")).toBe("채용 · STAR");
    expect(titleFor("/intranet/admin/stats")).toBe("통계 · STAR");
    expect(titleFor("/intranet/attendance/leave")).toBe("근태 · 인트라넷 · STAR");
    expect(titleFor("/intranet/approval/new")).toBe("기안 작성 · 인트라넷 · STAR");
    expect(titleFor("/intranet/approval/12")).toBe("결재 · 인트라넷 · STAR");
    expect(titleFor("/no-such-page")).toBe("페이지를 찾을 수 없습니다 · STAR");
  });

  it("경로가 바뀌면 브라우저 탭 제목을 바꾼다", () => {
    render(
      <MemoryRouter initialEntries={["/about/location"]}>
        <PageTitle />
      </MemoryRouter>,
    );
    expect(document.title).toBe("오시는 길 · STAR");
  });
});

describe("오류 화면", () => {
  function Boom(): never {
    throw new Error("boom");
  }

  it("화면에서 오류가 나면 흰 화면 대신 안내와 새로고침을 보여 주고, 경로가 바뀌면 다시 그린다", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <ErrorBoundary resetKey="/a">
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("화면을 표시하는 중 문제가 생겼습니다");
    expect(screen.getByRole("button", { name: "새로고침" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "홈으로" })).toHaveAttribute("href", "/");

    rerender(
      <ErrorBoundary resetKey="/b">
        <p>정상 화면</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText("정상 화면")).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe("배포 뒤 예전 페이지 파일", () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("페이지 파일을 못 받으면 한 번만 새로고침하고, 곧바로 또 실패하면 오류를 넘긴다", async () => {
    const reload = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, reload } as Location);
    const failing = () => Promise.reject(new TypeError("Failed to fetch dynamically imported module"));

    // 처음 실패: 새로고침하고 결과는 끝나지 않는다
    const first = loadWithReload(failing);
    await new Promise((r) => setTimeout(r, 0));
    expect(reload).toHaveBeenCalledTimes(1);
    void first;

    // 새로고침 직후 또 실패: 계속 새로고치지 않고 오류를 넘긴다 (오류 화면이 받는다)
    await expect(loadWithReload(failing)).rejects.toThrow("dynamically imported");
    expect(reload).toHaveBeenCalledTimes(1);

    // 성공하면 표시를 지운다
    await expect(loadWithReload(() => Promise.resolve({ ok: true }))).resolves.toEqual({ ok: true });
    expect(sessionStorage.getItem("chunkReloadAt")).toBeNull();
  });
});

describe("저장소가 막힌 환경", () => {
  afterEach(() => vi.restoreAllMocks());

  function blockStorage() {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
  }

  it("읽기·쓰기·지우기가 오류 없이 넘어간다", () => {
    blockStorage();
    expect(readStorage("theme")).toBeNull();
    expect(() => writeStorage("theme", "dark")).not.toThrow();
    expect(() => removeStorage("theme", "session")).not.toThrow();
  });

  it("테마를 바꿔도 화면이 멈추지 않는다", async () => {
    blockStorage();
    const { useTheme } = await import("../theme/ThemeContext");
    function Toggle() {
      const { theme, toggleTheme } = useTheme();
      const [clicked, setClicked] = useState(false);
      return (
        <button
          type="button"
          onClick={() => {
            toggleTheme();
            setClicked(true);
          }}
        >
          {theme} {clicked ? "바꿈" : ""}
        </button>
      );
    }
    render(
      <ThemeProvider>
        <Toggle />
      </ThemeProvider>,
    );
    await userEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toHaveTextContent("dark 바꿈");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });
});
