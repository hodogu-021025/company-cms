import { describe, expect, it } from "vitest";
import { formatPresence, reconcileMessages, type ChatMessage } from "./messenger";

const msg = (id: number, content = `m${id}`): ChatMessage => ({ id, roomId: 1, senderId: 2, senderName: "박팀장", content, createdAt: "", mine: false, noticePostId: null, noticeSummary: null });

describe("reconcileMessages", () => {
  it("최근 창 안의 메시지는 서버 것으로 바꿔 수정·삭제를 반영하고, 창보다 오래된 것은 남긴다", () => {
    const current = [msg(1), msg(2), msg(3), msg(4, "old")];
    // 서버 창: 3번은 지워졌고 4번은 고쳐졌고 5번이 새로 왔다
    const latest = [msg(2), msg(4, "edited"), msg(5)];
    expect(reconcileMessages(current, latest).map((m) => `${m.id}:${m.content}`)).toEqual(["1:m1", "2:m2", "4:edited", "5:m5"]);
  });

  it("서버 창이 비면 전부 지워진 것이다", () => {
    expect(reconcileMessages([msg(1)], [])).toEqual([]);
  });

  it("서버 창보다 새로 붙인 메시지(방금 보낸 것)는 창에 아직 없어도 남긴다", () => {
    const current = [msg(1), msg(2), msg(3, "방금 보냄")];
    expect(reconcileMessages(current, [msg(1), msg(2)]).map((m) => m.id)).toEqual([1, 2, 3]);
  });

  it("바뀐 게 없으면 같은 배열을 돌려줘 다시 그리지 않게 한다", () => {
    const current = [msg(1), msg(2)];
    expect(reconcileMessages(current, [msg(1), msg(2)])).toBe(current);
    expect(reconcileMessages(current, [msg(1), msg(2, "edited")])).not.toBe(current);
    const empty: ChatMessage[] = [];
    expect(reconcileMessages(empty, [])).toBe(empty);
  });
});

const now = new Date(2026, 8, 12, 14, 30); // 2026-09-12 14:30
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60000).toISOString();

describe("formatPresence", () => {
  it("온라인이면 접속 시각과 무관하게 온라인", () => {
    expect(formatPresence(true, ago(5000), now)).toBe("온라인");
  });

  it("24시간 안에는 몇 분·몇 시간 전으로 적는다", () => {
    expect(formatPresence(false, ago(0), now)).toBe("마지막 접속 방금 전");
    expect(formatPresence(false, ago(7), now)).toBe("마지막 접속 7분 전");
    expect(formatPresence(false, ago(3 * 60 + 20), now)).toBe("마지막 접속 3시간 전");
    expect(formatPresence(false, ago(23 * 60 + 59), now)).toBe("마지막 접속 23시간 전");
  });

  it("24시간이 지나면 날짜로 적고, 해가 다르면 연도까지 적는다", () => {
    expect(formatPresence(false, ago(24 * 60), now)).toBe("마지막 접속 9/11");
    expect(formatPresence(false, ago(40 * 24 * 60), now)).toBe("마지막 접속 8/3");
    expect(formatPresence(false, new Date(2025, 11, 31, 9, 0).toISOString(), now)).toBe("마지막 접속 2025.12.31");
  });

  it("접속 기록이 없으면 그렇다고 적는다", () => {
    expect(formatPresence(false, null, now)).toBe("접속 기록 없음");
  });
});
