// localStorage / sessionStorage 를 오류 없이 쓴다. 저장소가 막힌 환경(사파리 "모든 쿠키 차단", 일부 시크릿 모드,
// 사이트 데이터 차단)에서는 접근만 해도 예외가 나는데, 그 예외가 화면 전체를 멈추지 않게 실패는 조용히 넘긴다.
// 저장이 안 되면 기억해 두던 것(테마·자동 로그인·창 위치 등)을 다음에 다시 고를 뿐이다.
type Kind = "local" | "session";

function storage(kind: Kind): Storage | null {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readStorage(key: string, kind: Kind = "local"): string | null {
  try {
    return storage(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string, kind: Kind = "local"): void {
  try {
    storage(kind)?.setItem(key, value);
  } catch {
    // 저장소를 쓸 수 없거나 가득 찼다
  }
}

export function removeStorage(key: string, kind: Kind = "local"): void {
  try {
    storage(kind)?.removeItem(key);
  } catch {
    // 저장소를 쓸 수 없다
  }
}
