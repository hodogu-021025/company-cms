import { describe, expect, it } from "vitest";
import { canEditMessage, formatPresence, matchesName, reconcileMessages, sortChatUsers, type ChatMessage, type ChatUser } from "./messenger";

const msg = (id: number, content = `m${id}`): ChatMessage => ({ id, roomId: 1, senderId: 2, senderName: "박팀장", content, createdAt: "", mine: false, attachment: null, editedAt: null, deleted: false, replyTo: null, unreadBy: 0 });

describe("reconcileMessages", () => {
  it("창이 꽉 찼는데 화면과 겹치지 않으면 빈 구간을 이어 붙이지 않고 창으로 바꾼다", () => {
    const current = [msg(1), msg(2)];
    const latest = [msg(60), msg(61), msg(62)];
    // 창 크기 3: 1·2 와 60 사이에 못 받은 메시지가 있을 수 있다
    expect(reconcileMessages(current, latest, 3).map((m) => m.id)).toEqual([60, 61, 62]);
    // 창이 덜 찼으면 방의 메시지가 그게 전부라 빈 구간이 없다
    expect(reconcileMessages(current, latest, 50).map((m) => m.id)).toEqual([1, 2, 60, 61, 62]);
    // 겹치면 이어 붙인다
    expect(reconcileMessages([msg(1), msg(60)], latest, 3).map((m) => m.id)).toEqual([1, 60, 61, 62]);
  });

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
    // 본문은 같아도 수정 시각·삭제 여부가 바뀌면 새 배열이다 ("수정됨" 표시, 삭제 문구가 갱신되게)
    expect(reconcileMessages(current, [msg(1), { ...msg(2), editedAt: "2026-09-14T10:00:00" }])).not.toBe(current);
    expect(reconcileMessages(current, [msg(1), { ...msg(2), deleted: true }])).not.toBe(current);
    // 상대가 읽어 안 읽은 수가 바뀌거나, 답장 원본이 지워지면 새 배열이다 (읽음 표시·인용이 갱신되게)
    expect(reconcileMessages(current, [msg(1), { ...msg(2), unreadBy: 1 }])).not.toBe(current);
    const replied = [msg(1), { ...msg(2), replyTo: { id: 1, senderName: "박팀장", content: "m1", deleted: false } }];
    expect(reconcileMessages(replied, [msg(1), { ...msg(2), replyTo: { id: 1, senderName: "박팀장", content: "m1", deleted: false } }])).toBe(replied);
    expect(reconcileMessages(replied, [msg(1), { ...msg(2), replyTo: { id: 1, senderName: "박팀장", content: "삭제된 메시지입니다", deleted: true } }])).not.toBe(replied);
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

describe("sortChatUsers", () => {
  const user = (id: number, fullName: string, online: boolean, lastSeenAt: string | null): ChatUser => ({ id, fullName, department: null, online, lastSeenAt });

  it("온라인 → 최근 접속 순 → 접속 기록 없음, 같으면 이름순", () => {
    const sorted = sortChatUsers([
      user(1, "이대리", false, "2026-09-10T09:00:00"),
      user(2, "박팀장", false, null),
      user(3, "김직원", true, "2026-09-12T09:00:00"),
      user(4, "최사원", false, "2026-09-11T09:00:00"),
      user(5, "강과장", false, null),
      user(6, "홍대표", true, "2026-09-12T08:00:00"),
    ]);
    expect(sorted.map((u) => u.fullName)).toEqual(["김직원", "홍대표", "최사원", "이대리", "강과장", "박팀장"]);
  });

  it("원본 배열은 바꾸지 않는다", () => {
    const list = [user(1, "b", false, null), user(2, "a", false, null)];
    sortChatUsers(list);
    expect(list.map((u) => u.fullName)).toEqual(["b", "a"]);
  });
});

describe("matchesName", () => {
  it("빈 검색어는 전부 맞고, 부분 일치·대소문자·공백을 너그럽게 본다", () => {
    expect(matchesName("", "김직원")).toBe(true);
    expect(matchesName("  직원 ", "김직원")).toBe(true);
    expect(matchesName("kim", "Kim Lee")).toBe(true);
    expect(matchesName("개발", "김직원", "개발팀")).toBe(true);
    expect(matchesName("박", "김직원", null)).toBe(false);
  });
});

describe("canEditMessage", () => {
  const now = new Date("2026-09-14T10:00:00").getTime();
  const mineAt = (createdAt: string): ChatMessage => ({ ...msg(1), mine: true, createdAt });
  it("내가 보낸 지 5분 안의 메시지만 고칠 수 있다", () => {
    expect(canEditMessage(mineAt("2026-09-14T09:56:00"), now)).toBe(true);
    expect(canEditMessage(mineAt("2026-09-14T09:54:59"), now)).toBe(false);
    expect(canEditMessage({ ...mineAt("2026-09-14T09:59:00"), mine: false }, now)).toBe(false);
    expect(canEditMessage({ ...mineAt("2026-09-14T09:59:00"), deleted: true }, now)).toBe(false);
  });
});
