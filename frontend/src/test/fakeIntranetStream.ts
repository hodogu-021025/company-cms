import { vi } from "vitest";
import type { IntranetStream, StreamStatus } from "../lib/intranetStream";

// 화면 테스트용 가짜 실시간 연결. 실제 연결은 티켓 요청과 EventSource 가 필요해 jsdom 에서 쓸 수 없다.
// 사용: vi.mock("../../lib/intranetStream", async (importOriginal) => ({
//   ...(await importOriginal()), intranetStream: (await import("../../test/fakeIntranetStream")).fakeStream }))
let status: StreamStatus = "idle";
const listeners = new Set<() => void>();

export const fakeStream = {
  start: vi.fn(),
  stop: vi.fn(),
  getStatus: () => status,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
} satisfies IntranetStream;

// React 상태가 바뀌므로 act 안에서 부른다
export function setFakeStreamStatus(next: StreamStatus): void {
  status = next;
  listeners.forEach((listener) => listener());
}

export function resetFakeStream(): void {
  status = "idle";
  fakeStream.start.mockClear();
  fakeStream.stop.mockClear();
}
