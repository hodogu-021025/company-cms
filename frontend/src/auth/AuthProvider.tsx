import { useEffect, useState, type ReactNode } from "react";
import { apiJson, onSessionExpired, setAccessToken } from "../api/client";
import type { CurrentUser } from "../api/types";
import { removeStorage, writeStorage } from "../lib/safeStorage";
import { AuthContext } from "./AuthContext";

// "자동 로그인" 체크 여부를 기억해두는 localStorage 키. 서버에도 함께 보내, 체크하지 않으면 refreshToken 쿠키를
// 브라우저를 닫으면 사라지는 세션 쿠키로 받는다 (공용 PC 에서 다음 사람이 로그인을 이어받지 않게).
// 브라우저를 새로 열었을 때 쿠키로 자동 로그인을 시도할지는 이 값으로 판단한다.
const AUTO_LOGIN_KEY = "autoLogin";
// 체크 안 한 상태로 로그인한 "이 탭"에서는 새로고침해도 로그인이 풀리면 안 되니,
// 탭이 닫히면 사라지는 sessionStorage에 "이번 세션에서는 로그인 시도를 해도 된다"는 표시를 남긴다.
const SESSION_AUTHED_KEY = "sessionAuthed";

function shouldRestoreSession(): boolean {
  try {
    return localStorage.getItem(AUTO_LOGIN_KEY) === "true" || sessionStorage.getItem(SESSION_AUTHED_KEY) === "true";
  } catch {
    return false;
  }
}

// 로그인·refresh 응답: 액세스 토큰과 함께 프로필을 준다 (백엔드 TokenResponse)
interface SessionResponse {
  accessToken: string;
  user: CurrentUser;
}

async function fetchCurrentUser(): Promise<CurrentUser> {
  return apiJson<CurrentUser>("/users/me");
}

// 진행 중인 세션 복원 요청. 같은 때 또 부르면 새로 보내지 않고 이 응답을 같이 쓴다
let inFlightRestore: Promise<SessionResponse> | null = null;

function restoreSession(): Promise<SessionResponse> {
  if (!inFlightRestore) {
    inFlightRestore = apiJson<SessionResponse>("/auth/refresh", { method: "POST" }).finally(() => {
      inFlightRestore = null;
    });
  }
  return inFlightRestore;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  // 복원을 시도하지 않을 거면 처음부터 loading=false로 시작해, effect 안에서 동기적으로
  // setState를 호출하며 렌더를 한 번 더 유발하는 일이 없게 한다.
  const [loading, setLoading] = useState(shouldRestoreSession);

  useEffect(() => {
    // 새로고침 후에도 refreshToken 쿠키로 로그인 상태를 복원한다.
    // 쿠키가 없거나 만료됐으면 401이 나는데, 이건 "로그인 안 한 상태"일 뿐이라 정상 흐름이다.
    if (!shouldRestoreSession()) return;

    let cancelled = false;
    (async () => {
      try {
        // 응답에 프로필(/users/me 와 같은 모양)이 함께 오므로 한 번 더 묻지 않는다.
        // 복원 요청은 한 번만 나간다: 개발 모드(StrictMode)는 이 effect 를 두 번 돌리는데, 두 번 나가면 서버가 두 번째를
        // 같은 리프레시 토큰의 재사용으로 볼 수 있다 (진행 중인 요청을 공유한다)
        const { accessToken, user: me } = await restoreSession();
        setAccessToken(accessToken);
        if (!cancelled) setUser(me);
      } catch {
        setAccessToken(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 요청 도중 로그인 세션이 끝나면(재발급 실패) 화면의 로그인 상태도 푼다
  useEffect(
    () =>
      onSessionExpired(() => {
        setUser(null);
        try {
          localStorage.removeItem(AUTO_LOGIN_KEY);
          sessionStorage.removeItem(SESSION_AUTHED_KEY);
        } catch {
          // 저장소를 쓸 수 없는 환경이면 넘어간다
        }
      }),
    [],
  );

  async function login(username: string, password: string, autoLogin = false) {
    const { accessToken, user: me } = await apiJson<SessionResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password, rememberMe: autoLogin }),
    });
    setAccessToken(accessToken);
    setUser(me);

    // 저장소가 막혀 있어도 로그인은 된 것이다 (여기서 오류가 나면 로그인 화면이 "실패"로 보였다). 새로고침하면 다시 로그인할 뿐이다
    writeStorage(AUTO_LOGIN_KEY, String(autoLogin));
    writeStorage(SESSION_AUTHED_KEY, "true", "session");
  }

  async function logout() {
    try {
      await apiJson<void>("/auth/logout", { method: "POST" });
    } finally {
      // 쿠키 삭제 요청이 실패해도 최소한 이 브라우저 탭에서는 로그아웃된 것처럼 동작하도록 한다.
      setAccessToken(null);
      setUser(null);
      removeStorage(AUTO_LOGIN_KEY);
      removeStorage(SESSION_AUTHED_KEY, "session");
    }
  }

  async function refreshUser() {
    setUser(await fetchCurrentUser());
  }

  return <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>{children}</AuthContext.Provider>;
}
