import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage, ChatRoomSummary, UnreadCounts } from "../../api/messenger";

vi.mock("../LogoLoader", () => ({ LogoLoader: () => <div role="status" aria-label="불러오는 중" /> }));

const api = vi.hoisted(() => ({
  fetchRooms: vi.fn(),
  openDirectRoom: vi.fn(),
  fetchChatUsers: vi.fn(),
  fetchMessages: vi.fn(),
  sendMessage: vi.fn(),
  fetchUnreadCounts: vi.fn(),
}));
vi.mock("../../api/messenger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/messenger")>();
  return { ...actual, ...api };
});

import { prefetchRooms, resetChatCaches } from "./chatCache";
import { IntranetChatPanel } from "./IntranetChatPanel";

const company: ChatRoomSummary = { id: 1, type: "COMPANY", name: "전체", otherUserId: null, otherOnline: false, otherLastSeenAt: null, lastMessage: "회의 10시", lastSenderName: "박팀장", lastMessageAt: "2026-09-12T09:00:00", unreadCount: 3, unreadNoticeCount: 1 };
const direct: ChatRoomSummary = { id: 2, type: "DIRECT", name: "김직원", otherUserId: 7, otherOnline: true, otherLastSeenAt: new Date().toISOString(), lastMessage: null, lastSenderName: null, lastMessageAt: null, unreadCount: 0, unreadNoticeCount: 0 };

function message(id: number, content: string, mine: boolean, noticePostId: number | null = null, noticeSummary: string | null = null): ChatMessage {
  return { id, roomId: 1, senderId: mine ? 1 : 2, senderName: mine ? "나" : "박팀장", content, createdAt: "2026-09-12T09:00:00", mine, noticePostId, noticeSummary };
}

// 폴링은 끄고(아주 긴 간격) 동작만 검사한다
// 기존 검사는 관리자 기준(전체 방에도 쓸 수 있다). 직원 화면은 admin=false 로 따로 본다
function renderPanel(onUnreadChange?: (counts: UnreadCounts) => void, admin = true) {
  return render(
    <MemoryRouter>
      <IntranetChatPanel roomsPollMs={1e9} messagesPollMs={1e9} onUnreadChange={onUnreadChange} admin={admin} />
    </MemoryRouter>,
  );
}

describe("IntranetChatPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChatCaches();
    api.fetchRooms.mockResolvedValue([company, direct]);
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false)]);
    api.sendMessage.mockImplementation((_roomId: number, content: string) => Promise.resolve(message(11, content, true)));
    api.fetchChatUsers.mockResolvedValue([
      { id: 7, fullName: "김직원", department: "개발팀", online: true, lastSeenAt: new Date().toISOString() },
      { id: 8, fullName: "이대리", department: null, online: false, lastSeenAt: new Date(Date.now() - 3 * 60 * 60000).toISOString() },
    ]);
    api.openDirectRoom.mockResolvedValue({ ...direct, id: 3, name: "이대리", otherUserId: 8, otherOnline: false, otherLastSeenAt: new Date(Date.now() - 3 * 60 * 60000).toISOString() });
  });

  it("방 목록을 보여주고 안 읽은 수를 일반/공지로 나눠 알려 준다", async () => {
    const onUnread = vi.fn();
    renderPanel(onUnread);
    // 목록이 오기 전에는 글자 대신 로딩 아이콘
    expect(screen.getByRole("status", { name: "불러오는 중" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "전체 대화방 열기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "김직원 대화방 열기" })).toBeInTheDocument();
    expect(screen.getByText("박팀장: 회의 10시")).toBeInTheDocument();
    expect(screen.getByText("아직 대화가 없습니다")).toBeInTheDocument();
    expect(onUnread).toHaveBeenCalledWith({ messages: 2, notices: 1 });
  });

  it("다시 열면 지난번 목록·메시지를 먼저 그리고 서버 값으로 바꾼다 (로딩 아이콘 없이)", async () => {
    const first = renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "전체 대화방 열기" }));
    await screen.findByText("회의 10시");
    first.unmount();

    // 이후 서버 응답은 늦게 온다고 치고, 그 전에 캐시로 화면이 채워지는지 본다
    api.fetchRooms.mockReturnValue(new Promise(() => {}));
    api.fetchMessages.mockReturnValue(new Promise(() => {}));
    renderPanel();
    expect(screen.queryByRole("status", { name: "불러오는 중" })).toBeNull();
    expect(screen.getByRole("button", { name: "전체 대화방 열기" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "전체 대화방 열기" }));
    expect(screen.getByText("회의 10시")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "불러오는 중" })).toBeNull();
  });

  it("미리 받기(prefetch)로 받아 둔 목록은 처음 열 때부터 바로 보인다", async () => {
    await prefetchRooms();
    expect(api.fetchRooms).toHaveBeenCalledTimes(1);
    api.fetchRooms.mockReturnValue(new Promise(() => {}));
    renderPanel();
    expect(screen.getByRole("button", { name: "김직원 대화방 열기" })).toBeInTheDocument();
    // 이미 받아 둔 게 있으면 다시 미리 받지 않는다
    await prefetchRooms();
    expect(api.fetchRooms).toHaveBeenCalledTimes(2); // 패널이 열리며 정식으로 한 번 더 읽은 것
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

describe("IntranetChatPanel 메시지 속 링크", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChatCaches();
    api.fetchRooms.mockResolvedValue([company]);
  });

  it("바깥 주소는 새 탭 링크로, 우리 사이트 주소는 앱 안 이동 링크로 그린다", async () => {
    // jsdom 의 origin 은 http://localhost:3000
    api.fetchMessages.mockResolvedValue([
      message(30, "자료: https://example.com/docs. 공지는 http://localhost:3000/board/12 봐주세요", false),
    ]);
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "전체 대화방 열기" }));
    const external = await screen.findByRole("link", { name: "https://example.com/docs" });
    expect(external).toHaveAttribute("href", "https://example.com/docs");
    expect(external).toHaveAttribute("target", "_blank");
    expect(external).toHaveAttribute("rel", "noopener noreferrer");
    const internal = screen.getByRole("link", { name: "http://localhost:3000/board/12" });
    expect(internal).toHaveAttribute("href", "/board/12");
    expect(internal).not.toHaveAttribute("target");
    // 링크 앞뒤 글은 그대로 남는다
    expect(screen.getByText(/봐주세요$/)).toBeInTheDocument();
  });
});

describe("IntranetChatPanel 검색·정렬", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChatCaches();
    api.fetchRooms.mockResolvedValue([company, direct, { ...direct, id: 4, name: "이대리", otherUserId: 8 }]);
    // 서버는 이름순으로 주지만 화면은 온라인 → 최근 접속 순으로 놓아야 한다
    api.fetchChatUsers.mockResolvedValue([
      { id: 7, fullName: "김직원", department: "개발팀", online: false, lastSeenAt: "2026-09-10T09:00:00" },
      { id: 8, fullName: "이대리", department: "영업팀", online: true, lastSeenAt: "2026-09-12T09:00:00" },
      { id: 9, fullName: "박팀장", department: null, online: false, lastSeenAt: null },
      { id: 10, fullName: "최사원", department: "개발팀", online: false, lastSeenAt: "2026-09-11T09:00:00" },
    ]);
  });

  it("대화방 목록을 이름으로 거른다", async () => {
    renderPanel();
    await screen.findByRole("button", { name: "전체 대화방 열기" });
    await userEvent.type(screen.getByRole("searchbox", { name: "대화방 검색" }), "대리");
    expect(screen.getByRole("button", { name: "이대리 대화방 열기" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "전체 대화방 열기" })).toBeNull();
    expect(screen.queryByRole("button", { name: "김직원 대화방 열기" })).toBeNull();
    await userEvent.type(screen.getByRole("searchbox", { name: "대화방 검색" }), "없음");
    expect(screen.getByText('"대리없음"에 맞는 대화방이 없습니다.')).toBeInTheDocument();
  });

  it("새 대화의 동료는 온라인 → 최근 접속 순이고, 이름·부서로 검색된다", async () => {
    renderPanel();
    await screen.findByRole("button", { name: "전체 대화방 열기" });
    await userEvent.click(screen.getByRole("button", { name: "+ 새 대화" }));
    await screen.findByRole("button", { name: "박팀장와 대화" });
    const names = screen.getAllByRole("button", { name: /와 대화$/ }).map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["이대리와 대화", "최사원와 대화", "김직원와 대화", "박팀장와 대화"]);

    const search = screen.getByRole("searchbox", { name: "동료 검색" });
    await userEvent.type(search, "개발");
    expect(screen.getAllByRole("button", { name: /와 대화$/ }).map((b) => b.getAttribute("aria-label"))).toEqual(["최사원와 대화", "김직원와 대화"]);
    await userEvent.clear(search);
    await userEvent.type(search, "없는사람");
    expect(screen.getByText('"없는사람"에 맞는 동료가 없습니다.')).toBeInTheDocument();

    // 목록으로 돌아가면 검색어는 비워진다
    await userEvent.click(screen.getByRole("button", { name: "목록으로" }));
    expect(screen.getByRole("searchbox", { name: "대화방 검색" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "전체 대화방 열기" })).toBeInTheDocument();
  });
});

describe("IntranetChatPanel 전체 방 쓰기 권한", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChatCaches();
    api.fetchRooms.mockResolvedValue([company, direct]);
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false)]);
  });

  it("직원에게는 전체 방 입력창 대신 안내가 보이고, 1:1 방에서는 쓸 수 있다", async () => {
    renderPanel(undefined, false);
    await userEvent.click(await screen.findByRole("button", { name: "전체 대화방 열기" }));
    await screen.findByText("회의 10시");
    expect(screen.getByText("전체 방에는 관리자만 글을 쓸 수 있습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "메시지 입력" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "대화 목록으로" }));
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    expect(await screen.findByRole("textbox", { name: "메시지 입력" })).toBeInTheDocument();
  });

  it("관리자에게는 전체 방 입력창이 그대로 보인다", async () => {
    renderPanel(undefined, true);
    await userEvent.click(await screen.findByRole("button", { name: "전체 대화방 열기" }));
    expect(await screen.findByRole("textbox", { name: "메시지 입력" })).toBeInTheDocument();
    expect(screen.queryByText("전체 방에는 관리자만 글을 쓸 수 있습니다.")).toBeNull();
  });
});
