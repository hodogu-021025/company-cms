// 커스텀 커서(CustomCursor)가 구독하는 아주 작은 전역 상태.
//  - loading: LogoLoader 가 화면에 하나라도 떠 있으면 true → 커서가 로딩 애니메이션으로 바뀐다
// React 바깥에서도 갱신할 수 있게 useSyncExternalStore 방식으로 만든다.

export interface CursorState {
  loading: boolean;
}

let loadingCount = 0;
let snapshot: CursorState = { loading: false };
const listeners = new Set<() => void>();

function emit() {
  const next = { loading: loadingCount > 0 };
  if (next.loading === snapshot.loading) return;
  snapshot = next;
  listeners.forEach((listener) => listener());
}

export const cursorStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot(): CursorState {
    return snapshot;
  },
  // 로딩 표시가 마운트/언마운트될 때 짝으로 부른다
  pushLoading() {
    loadingCount += 1;
    emit();
  },
  popLoading() {
    loadingCount = Math.max(0, loadingCount - 1);
    emit();
  },
};
