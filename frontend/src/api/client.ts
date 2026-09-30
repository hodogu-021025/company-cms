const BASE_URL = "/api";

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

// 로그인한 줄 알고 보낸 요청이 401 을 받고 재발급(refresh)까지 실패하면 로그인 세션이 끝난 것이다.
// AuthProvider 가 이 알림을 받아 화면의 로그인 상태도 풀어, 로그인된 것처럼 보이는데 요청만 계속 실패하는 일이 없게 한다
const sessionExpiredListeners = new Set<() => void>();

export function onSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

interface ApiErrorBody {
  message?: string;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function buildRequest(path: string, options: RequestInit): [string, RequestInit] {
  const headers = new Headers(options.headers);
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  // 백엔드 응답 필드(예: AttachmentResponse.downloadUrl) 중에는 이미 "/api"가 붙은
  // 절대 경로로 내려오는 것도 있어서, 그대로 넘어오면 다시 붙이지 않는다 (/api/api/... 방지).
  const url = path.startsWith(`${BASE_URL}/`) ? path : `${BASE_URL}${path}`;
  return [url, { ...options, headers, credentials: "include" }];
}

// 액세스 토큰은 30분짜리라, 탭을 오래 켜두면 로그인 세션(refreshToken 쿠키)은 멀쩡한데
// 메모리에 든 액세스 토큰만 만료돼서 401이 나는 경우가 생긴다. 동시에 여러 요청이 401을 받아도
// /auth/refresh는 한 번만 나가도록(진행 중인 재발급을 공유) inFlightRefresh로 묶는다.
let inFlightRefresh: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      try {
        const response = await fetch(`${BASE_URL}/auth/refresh`, { method: "POST", credentials: "include" });
        if (!response.ok) {
          accessToken = null;
          return false;
        }
        const body = (await response.json()) as { accessToken: string };
        accessToken = body.accessToken;
        return true;
      } catch {
        accessToken = null;
        return false;
      }
    })();
    inFlightRefresh.finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const [url, init] = buildRequest(path, options);
  const response = await fetch(url, init);

  // /auth/**는 재시도 대상에서 제외: 로그인 실패(401)를 재발급 시도로 오해하면 안 되고,
  // /auth/refresh 자체가 401이면 재발급도 이미 실패한 것이라 재시도할 게 없다.
  if (response.status === 401 && !path.startsWith("/auth/")) {
    const hadSession = accessToken !== null;
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      const [retryUrl, retryInit] = buildRequest(path, options);
      return fetch(retryUrl, retryInit);
    }
    if (hadSession) sessionExpiredListeners.forEach((listener) => listener());
  }

  return response;
}

async function toApiError(response: Response): Promise<ApiError> {
  let message = `요청이 실패했습니다. (${response.status})`;
  try {
    const body = (await response.json()) as ApiErrorBody;
    if (body.message) {
      message = body.message;
    }
  } catch {
    // 본문이 없거나 JSON이 아닌 응답(예: 500 에러 페이지)은 기본 메시지를 사용
  }
  return new ApiError(message, response.status);
}

export async function apiJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, options);

  if (!response.ok) {
    throw await toApiError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export interface ConditionalResult<T> {
  body: T;
  // 서버가 준 ETag. 다음 조건부 요청에 그대로 되돌려 준다
  etag: string | null;
}

// 조건부 GET (폴링용). 지난 응답의 ETag 를 If-None-Match 로 보내고, 서버가 "바뀐 게 없다"(304)고 하면 null 을 돌려준다.
// 브라우저 캐시에 맡기지 않고 직접 하는 이유: 인증 응답에는 no-store 가 붙어 브라우저가 저장하지 않기 때문이다.
export async function apiJsonIfChanged<T>(path: string, etag: string | null): Promise<ConditionalResult<T> | null> {
  const response = await apiFetch(path, etag ? { headers: { "If-None-Match": etag } } : {});
  if (response.status === 304) {
    return null;
  }
  if (!response.ok) {
    throw await toApiError(response);
  }
  return { body: (await response.json()) as T, etag: response.headers.get("ETag") };
}

// <a href>로 바로 못 거는 이유: 접근 토큰을 쿠키가 아니라 메모리(Authorization 헤더)로만 들고 있어서,
// 일반 브라우저 네비게이션에는 토큰이 안 실린다. PUBLIC 카테고리는 그래도 되지만 EMPLOYEE 이상은 401이 난다.
// 인증 헤더를 붙여 파일을 받아 온다 (첨부 다운로드, 본문 속 이미지 표시). <img src> 는 헤더를 못 붙이므로 이걸 거친다.
export async function fetchBlob(path: string): Promise<Blob> {
  const response = await apiFetch(path);
  if (!response.ok) {
    // 서버가 이유를 보내주면(권한 없음 / 파일 없음 등) 그대로 보여준다
    let message = `파일을 다운로드하지 못했습니다. (${response.status})`;
    try {
      const body = (await response.json()) as ApiErrorBody;
      if (body.message) message = body.message;
    } catch {
      // 본문이 JSON이 아니면 기본 메시지
    }
    throw new ApiError(message, response.status);
  }
  return response.blob();
}

export async function downloadFile(path: string, filename: string): Promise<void> {
  const blob = await fetchBlob(path);
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
