import { readStorage, removeStorage, writeStorage } from "./safeStorage";

// 배포하면 페이지 파일 이름(해시)이 바뀐다. 배포 전에 사이트를 열어 둔 사람이 아직 받지 않은 페이지로 옮기면
// 이미 지워진 예전 파일을 받으려다 실패한다 (404). 그때는 새 index.html 을 받도록 한 번만 새로고침한다.
// 새로고침한 뒤에도 실패하면(서버 장애 등) 계속 새로고치지 않게 잠깐 동안은 오류를 그대로 넘겨 오류 화면이 받게 한다
const RELOAD_KEY = "chunkReloadAt";
const RELOAD_WINDOW_MS = 30_000;

export function loadWithReload<T>(loader: () => Promise<T>): Promise<T> {
  return loader().then(
    (module) => {
      removeStorage(RELOAD_KEY, "session");
      return module;
    },
    (error: unknown) => {
      const last = Number(readStorage(RELOAD_KEY, "session") ?? 0);
      if (Date.now() - last > RELOAD_WINDOW_MS) {
        writeStorage(RELOAD_KEY, String(Date.now()), "session");
        window.location.reload();
        // 새로고침되는 동안은 아무것도 그리지 않는다
        return new Promise<T>(() => {});
      }
      throw error;
    },
  );
}
