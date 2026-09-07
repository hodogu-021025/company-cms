const BASE_URL = "/api";

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

interface ApiErrorBody {
  message?: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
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

  // refreshToken 쿠키 송수신을 위해 항상 포함. 개발 환경에서는 Vite 프록시가
  // /api를 같은 오리진으로 보이게 하므로 실제로는 same-origin 요청이 된다.
  return fetch(url, { ...options, headers, credentials: "include" });
}

export async function apiJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, options);

  if (!response.ok) {
    let message = `요청이 실패했습니다. (${response.status})`;
    try {
      const body = (await response.json()) as ApiErrorBody;
      if (body.message) {
        message = body.message;
      }
    } catch {
      // 본문이 없거나 JSON이 아닌 응답(예: 500 에러 페이지)은 기본 메시지를 사용
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

// <a href>로 바로 못 거는 이유: 접근 토큰을 쿠키가 아니라 메모리(Authorization 헤더)로만 들고 있어서,
// 일반 브라우저 네비게이션에는 토큰이 안 실린다. PUBLIC 카테고리는 그래도 되지만 EMPLOYEE 이상은 401이 난다.
export async function downloadFile(path: string, filename: string): Promise<void> {
  const response = await apiFetch(path);
  if (!response.ok) {
    throw new ApiError(`파일을 다운로드하지 못했습니다. (${response.status})`, response.status);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
