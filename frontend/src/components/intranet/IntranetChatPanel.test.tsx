import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage, ChatRoomSummary } from "../../api/messenger";

vi.mock("../LogoLoader", () => ({ LogoLoader: () => <div role="status" aria-label="불러오는 중" /> }));

const api = vi.hoisted(() => ({
  fetchRooms: vi.fn(),
  openDirectRoom: vi.fn(),
  fetchChatUsers: vi.fn(),
  fetchMessages: vi.fn(),
  sendMessage: vi.fn(),
  fetchUnreadCount: vi.fn(),
}));
vi.mock("../../api/messenger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/messenger")>();
  return { ...actual, ...api };
});

import { IntranetChatPanel } from "./IntranetChatPanel";

const company: ChatRoomSummary = { id: 1, type: "COMPANY", name: "전체", otherUserId: null, otherOnline: false, otherLastSeenAt: null, lastMessage: "회의 10시", lastSenderName: "박팀장", lastMessageAt: "2026-09-12T09:00:00", unreadCount: 2 };
const direct: ChatRoomSummary = { id: 2, type: "DIRECT", name: "김직원", otherUserId: 7, otherOnline: true, otherLastSeenAt: new Date().toISOString(), lastMessage: null, lastSenderName: null, lastMessageAt: null, unreadCount: 0 };

function message(id: number, content: string, mine: boolean, noticePostId: number | null = null, noticeSummary: string | null = null, noticeDeleted = false): ChatMessage {
  return { id, roomId: 1, senderId: mine ? 1 : 2, senderName: mine ? "나" : "박팀장", content, createdAt: "2026-09-12T09:00:00", mine, noticePostId, noticeSummary, noticeDeleted };
}

// 폴링은 끄고(아주 긴 간격) 동작만 검사한다
function renderPanel(onUnreadChange?: (n: number) => void) {
  return render(
    <MemoryRouter>
      <IntranetChatPanel roomsPollMs={1e9} messagesPollMs={1e9} onUnreadChange={onUnreadChange} />
    </MemoryRouter>,
  );
}

describe("IntranetChatPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchRooms.mockResolvedValue([company, direct]);
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false)]);
    api.sendMessage.mockImplementation((_roomId: number, content: string) => Promise.resolve(message(11, content, true)));
    api.fetchChatUsers.mockResolvedValue([
      { id: 7, fullName: "김직원", department: "개발팀", online: true, lastSeenAt: new Date().toISOString() },
      { id: 8, fullName: "이대리", department: null, online: false, lastSeenAt: new Date(Date.now() - 3 * 60 * 60000).toISOString() },
    ]);
    api.openDirectRoom.mockResolvedValue({ ...direct, id: 3, name: "이대리", otherUserId: 8, otherOnline: false, otherLastSeenAt: new Date(Date.now() - 3 * 60 * 60000).toISOString() });
  });

  it("방 목록을 보여주고 안 읽은 총합을 알려 준다", async () => {
    const onUnread = vi.fn();
    renderPanel(onUnread);
    // 목록이 오기 전에는 글자 대신 로딩 아이콘
    expect(screen.getByRole("status", { name: "불러오는 중" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "전체 대화방 열기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "김직원 대화방 열기" })).toBeInTheDocument();
    expect(screen.getByText("박팀장: 회의 10시")).toBeInTheDocument();
    expect(screen.getByText("아직 대화가 없습니다")).toBeInTheDocument();
    expect(onUnread).toHaveBeenCalledWith(2);
  });

  it("방을 열면 메시지를 읽고, 보낸 메시지는 바로 목록에 붙는다", async () => {
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "전체 대화방 열기" }));
    expect(api.fetchMessages).toHaveBeenCalledWith(1);
    expect(await screen.findByText("회의 10시")).toBeInTheDocument();
    expect(screen.getByText("박팀장")).toBeInTheDocument(); // 남의 메시지에는 이름이 붙는다

    const input = screen.getByRole("textbox", { name: "메시지 입력" });
    expect(screen.getByRole("button", { name: "보내기" })).toBeDisabled();
    await userEvent.type(input, "네 알겠습니다");
    await userEvent.click(screen.getByRole("button", { name: "보내기" }));
    expect(api.sendMessage).toHaveBeenCalledWith(1, "네 알겠습니다");
    expect(await screen.findByText("네 알겠습니다")).toBeInTheDocument();
    expect(input).toHaveValue("");

    // 목록으로 돌아가면 목록을 다시 읽는다
    await userEvent.click(screen.getByRole("button", { name: "대화 목록으로" }));
    expect(await screen.findByRole("button", { name: "전체 대화방 열기" })).toBeInTheDocument();
    expect(api.fetchRooms).toHaveBeenCalledTimes(2);
  });

  it("공지 알림 메시지는 제목·요약·시간·작성자 카드로 그리고 공지 상세로 이어진다", async () => {
    api.fetchMessages.mockResolvedValue([message(20, "📢 새 공지: 추석 연휴 근무 안내", false, 77, "연휴 기간 당직 안내입니다")]);
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "전체 대화방 열기" }));
    const card = await screen.findByRole("link", { name: "공지 보기: 추석 연휴 근무 안내" });
    expect(card).toHaveAttribute("href", "/board/77");
    expect(card.style.width).toBe("100%");
    expect(within(card).getByText("📢 추석 연휴 근무 안내")).toBeInTheDocument();
    expect(within(card).getByText("연휴 기간 당직 안내입니다")).toBeInTheDocument();
    expect(within(card).getByText(/· 박팀장$/)).toBeInTheDocument();
  });

  it("삭제된 공지의 카드는 링크 없이 '삭제된 공지'로 남는다", async () => {
    api.fetchMessages.mockResolvedValue([message(21, "📢 새 공지: 지난 공지", false, 78, "요약", true)]);
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "전체 대화방 열기" }));
    expect(await screen.findByText("삭제된 공지입니다")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /지난 공지/ })).toBeNull();
    expect(screen.queryByText("요약")).toBeNull();
  });

  it("새 대화에서 동료를 고르면 1:1 방을 열어 들어간다", async () => {
    renderPanel();
    await screen.findByRole("button", { name: "전체 대화방 열기" });
    await userEvent.click(screen.getByRole("button", { name: "+ 새 대화" }));
    // 온라인인 동료는 "온라인", 아닌 동료는 마지막 접속 시각
    expect(within(screen.getByRole("button", { name: "김직원와 대화" })).getByText("온라인")).toBeInTheDocument();
    const pick = await screen.findByRole("button", { name: "이대리와 대화" });
    expect(within(pick).queryByText("개발팀")).toBeNull();
    expect(within(pick).getByText("마지막 접속 3시간 전")).toBeInTheDocument();
    await userEvent.click(pick);
    expect(api.openDirectRoom).toHaveBeenCalledWith(8);
    expect(await screen.findByRole("button", { name: "대화 목록으로" })).toBeInTheDocument();
    expect(api.fetchMessages).toHaveBeenCalledWith(3);
    // 방 머리에도 상대의 접속 상태가 보인다
    expect(screen.getByText("마지막 접속 3시간 전")).toBeInTheDocument();
  });
});
