import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiJson, onSessionExpired, setAccessToken } from "./client";

function response(status: number, body?: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

const fetchMock = vi.fn<typeof fetch>();

function requests() {
  return fetchMock.mock.calls.map(([url, init]) => ({
    url: String(url),
    method: init?.method ?? "GET",
    auth: new Headers(init?.headers).get("Authorization"),
  }));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  setAccessToken(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiJson", () => {
  it("/api 접두어와 Bearer 토큰을 붙여 요청한다", async () => {
    setAccessToken("token-1");
    fetchMock.mockResolvedValueOnce(response(200, { ok: true }));

    await expect(apiJson("/users/me")).resolves.toEqual({ ok: true });
    expect(requests()).toEqual([{ url: "/api/users/me", method: "GET", auth: "Bearer token-1" }]);
  });

  it("이미 /api로 시작하는 경로는 접두어를 다시 붙이지 않는다", async () => {
    fetchMock.mockResolvedValueOnce(response(200, {}));

    await apiJson("/api/attachments/1/download");
    expect(requests()[0].url).toBe("/api/attachments/1/download");
  });

  it("401이면 refresh 한 번 뒤 새 토큰으로 같은 요청을 재시도한다", async () => {
    setAccessToken("stale");
    fetchMock
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200, { accessToken: "fresh" }))
      .mockResolvedValueOnce(response(200, { username: "tester" }));

    await expect(apiJson("/users/me")).resolves.toEqual({ username: "tester" });
    expect(requests()).toEqual([
      { url: "/api/users/me", method: "GET", auth: "Bearer stale" },
      { url: "/api/auth/refresh", method: "POST", auth: null },
      { url: "/api/users/me", method: "GET", auth: "Bearer fresh" },
    ]);
  });

  it("refresh까지 실패하면 원래 401을 ApiError로 던지고, 로그인해 있던 세션이 끝났다고 알린다", async () => {
    const expired = vi.fn();
    const stop = onSessionExpired(expired);
    setAccessToken("stale");
    fetchMock.mockResolvedValueOnce(response(401)).mockResolvedValueOnce(response(401));

    await expect(apiJson("/users/me")).rejects.toMatchObject({ status: 401 });
    expect(requests()).toHaveLength(2);
    expect(expired).toHaveBeenCalledTimes(1);

    // 처음부터 로그인하지 않은 상태의 401 은 세션이 끝난 것이 아니다
    fetchMock.mockResolvedValueOnce(response(401)).mockResolvedValueOnce(response(401));
    await expect(apiJson("/users/me")).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledTimes(1);
    stop();
  });

  it("/auth/ 경로의 401(로그인 실패)은 재발급을 시도하지 않는다", async () => {
    fetchMock.mockResolvedValueOnce(response(401, { message: "아이디 또는 비밀번호가 일치하지 않습니다." }));

    await expect(apiJson("/auth/login", { method: "POST" })).rejects.toThrow("아이디 또는 비밀번호가 일치하지 않습니다.");
    expect(requests()).toHaveLength(1);
  });

  it("동시에 여러 요청이 401을 받아도 refresh는 한 번만 나간다", async () => {
    setAccessToken("stale");
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (url, init) => {
      const path = String(url);
      if (path.endsWith("/auth/refresh")) {
        refreshCalls++;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return response(200, { accessToken: "fresh" });
      }
      const auth = new Headers(init?.headers).get("Authorization");
      return auth === "Bearer fresh" ? response(200, { path }) : response(401);
    });

    const [a, b] = await Promise.all([apiJson<{ path: string }>("/posts"), apiJson<{ path: string }>("/categories")]);

    expect(a.path).toBe("/api/posts");
    expect(b.path).toBe("/api/categories");
    expect(refreshCalls).toBe(1);
  });

  it("204 응답은 undefined를 돌려준다", async () => {
    fetchMock.mockResolvedValueOnce(response(204));

    await expect(apiJson("/inquiries/1", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("오류 본문의 message를 ApiError 메시지로 쓰고, 본문이 없으면 상태 코드를 안내한다", async () => {
    fetchMock.mockResolvedValueOnce(response(400, { message: "이메일 형식이 올바르지 않습니다." }));
    await expect(apiJson("/inquiries")).rejects.toThrow("이메일 형식이 올바르지 않습니다.");

    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => { throw new Error("no body"); } } as unknown as Response);
    const error = await apiJson("/inquiries").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe("요청이 실패했습니다. (500)");
  });
});
