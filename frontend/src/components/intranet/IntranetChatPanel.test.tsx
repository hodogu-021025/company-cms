import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage, ChatRoomSummary, UnreadCounts } from "../../api/messenger";

vi.mock("../LogoLoader", () => ({ LogoLoader: () => <div role="status" aria-label="불러오는 중" /> }));
// 사진 첨부는 인증을 붙여 blob 으로 받는다. 테스트에서는 가짜 blob 을 돌려주고 object URL 만 흉내 낸다
const client = vi.hoisted(() => ({ fetchBlob: vi.fn(), downloadFile: vi.fn() }));
vi.mock("../../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/client")>();
  return { ...actual, fetchBlob: client.fetchBlob, downloadFile: client.downloadFile };
});

const api = vi.hoisted(() => ({
  fetchRooms: vi.fn(),
  openDirectRoom: vi.fn(),
  fetchChatUsers: vi.fn(),
  fetchMessages: vi.fn(),
  fetchOlderMessages: vi.fn(),
  sendMessage: vi.fn(),
  searchMessages: vi.fn(),
  editMessage: vi.fn(),
  deleteMessage: vi.fn(),
  sendAttachment: vi.fn(),
  setRoomPinned: vi.fn(),
  fetchUnreadCounts: vi.fn(),
}));
vi.mock("../../api/messenger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/messenger")>();
  return { ...actual, ...api };
});

// 실시간 연결 상태는 가짜로 둔다 (기본 idle = 끊김이라 기존 검사는 폴링 기준 그대로)
vi.mock("../../lib/intranetStream", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/intranetStream")>();
  const { fakeStream } = await import("../../test/fakeIntranetStream");
  return { ...actual, intranetStream: fakeStream };
});

import { prefetchRooms, resetChatCaches } from "./chatCache";
import { IntranetChatPanel } from "./IntranetChatPanel";
import { NOTIFICATIONS_CHANGED_EVENT } from "../../api/notifications";
import { CHAT_CHANGED_EVENT } from "../../lib/intranetStream";
import { resetFakeStream, setFakeStreamStatus } from "../../test/fakeIntranetStream";

function emitChatChanged(roomIds: number[]) {
  window.dispatchEvent(new CustomEvent(CHAT_CHANGED_EVENT, { detail: { roomIds } }));
}

const company: ChatRoomSummary = { id: 1, type: "COMPANY", name: "공지", otherUserId: null, otherOnline: false, otherLastSeenAt: null, lastMessage: "회의 10시", lastSenderName: "박팀장", lastMessageAt: "2026-09-12T09:00:00", unreadCount: 3, pinned: false, bot: false };
const direct: ChatRoomSummary = { id: 2, type: "DIRECT", name: "김직원", otherUserId: 7, otherOnline: true, otherLastSeenAt: new Date().toISOString(), lastMessage: null, lastSenderName: null, lastMessageAt: null, unreadCount: 0, pinned: false, bot: false };

function message(id: number, content: string, mine: boolean): ChatMessage {
  return { id, roomId: 1, senderId: mine ? 1 : 2, senderName: mine ? "나" : "박팀장", content, createdAt: "2026-09-12T09:00:00", mine, attachment: null, editedAt: null, deleted: false, replyTo: null, unreadBy: 0 };
}

// 폴링은 끄고(아주 긴 간격) 동작만 검사한다
// 기존 검사는 관리자 기준(전체 방에도 쓸 수 있다). 직원 화면은 admin=false 로 따로 본다
function renderPanel(onUnreadChange?: (counts: UnreadCounts) => void, admin = true, messagesPollMs = 1e9) {
  return render(
    <MemoryRouter>
      <IntranetChatPanel roomsPollMs={1e9} messagesPollMs={messagesPollMs} onUnreadChange={onUnreadChange} admin={admin} />
    </MemoryRouter>,
  );
}

describe("IntranetChatPanel", () => {
  // 키보드·터치에서도 상단 고정 메뉴를 열 수 있다 (공지 방·봇 방에는 메뉴가 없다)
  it("대화방 줄의 메뉴 버튼으로 상단 고정할 수 있다", async () => {
    api.fetchRooms.mockResolvedValue([company, direct]);
    api.setRoomPinned.mockResolvedValue(undefined);
    renderPanel();
    await screen.findByRole("button", { name: "김직원 대화방 열기" });
    expect(screen.queryByRole("button", { name: "공지 대화방 메뉴 열기" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "김직원 대화방 메뉴 열기" }));
    const item = screen.getByRole("menuitem", { name: "상단 고정" });
    expect(item).toHaveFocus();
    await userEvent.click(item);
    expect(api.setRoomPinned).toHaveBeenCalledWith(2, true);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    resetChatCaches();
    api.fetchRooms.mockResolvedValue([company, direct, { ...direct, id: 4, name: "최과장", otherUserId: 9, lastMessage: "📎 자료.pdf", lastMessageAt: "2026-09-12T08:00:00" }]);
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false)]);
    api.sendMessage.mockImplementation((_roomId: number, content: string) => Promise.resolve(message(11, content, true)));
    api.fetchChatUsers.mockResolvedValue([
      { id: 7, fullName: "김직원", department: "개발팀", online: true, lastSeenAt: new Date().toISOString() },
      { id: 8, fullName: "이대리", department: null, online: false, lastSeenAt: new Date(Date.now() - 3 * 60 * 60000).toISOString() },
    ]);
    api.openDirectRoom.mockResolvedValue({ ...direct, id: 3, name: "이대리", otherUserId: 8, otherOnline: false, otherLastSeenAt: new Date(Date.now() - 3 * 60 * 60000).toISOString() });
  });

  it("방 목록을 보여주고 안 읽은 메시지 수를 알려 준다", async () => {
    const onUnread = vi.fn();
    renderPanel(onUnread);
    // 목록이 오기 전에는 글자 대신 로딩 아이콘
    expect(screen.getByRole("status", { name: "불러오는 중" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "공지 대화방 열기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "김직원 대화방 열기" })).toBeInTheDocument();
    expect(screen.getByText("박팀장: 회의 10시")).toBeInTheDocument();
    // 파일만 보낸 방의 미리보기는 "📎" 이모티콘 대신 클립 아이콘 + 파일 이름
    expect(screen.queryByText(/📎/)).toBeNull();
    expect(screen.getByText("자료.pdf")).toBeInTheDocument();
    expect(screen.getByText("아직 대화가 없습니다")).toBeInTheDocument();
    expect(onUnread).toHaveBeenCalledWith({ messages: 3 });
  });

  it("방을 맨 위로 올리면 이전 메시지 한 페이지를 앞에 붙이고, 한 페이지보다 적게 오면 더 받지 않는다", async () => {
    // 첫 창이 꽉 찼을 때(50건)만 더 오래된 것이 있을 수 있다
    const window50 = Array.from({ length: 50 }, (_, i) => message(101 + i, `메시지 ${101 + i}`, false));
    api.fetchMessages.mockResolvedValue(window50);
    // 응답을 붙잡아 두고, 받는 동안 목록 위에 공통 로딩 이미지가 보이는지 본다
    let resolveOlder: (value: ChatMessage[]) => void = () => {};
    api.fetchOlderMessages.mockReturnValueOnce(new Promise<ChatMessage[]>((resolve) => (resolveOlder = resolve))).mockResolvedValue([]);
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    const list = (await screen.findByText("메시지 101")).closest("[aria-live]") as HTMLElement;

    fireEvent.scroll(list, { target: { scrollTop: 0 } });

    await waitFor(() => expect(api.fetchOlderMessages).toHaveBeenCalledWith(1, 101));
    expect(within(list).getByRole("status", { name: "불러오는 중" })).toBeInTheDocument();
    await act(async () => resolveOlder([message(60, "아주 오래된 이야기", false)]));
    expect(within(list).queryByRole("status", { name: "불러오는 중" })).toBeNull();
    expect(await screen.findByText("아주 오래된 이야기")).toBeInTheDocument();
    // 한 페이지(50)보다 적게 왔으니 더 올려도 다시 묻지 않는다
    fireEvent.scroll(list, { target: { scrollTop: 0 } });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(api.fetchOlderMessages).toHaveBeenCalledTimes(1);
  });

  it("첫 창이 한 페이지보다 작으면 이전 메시지를 묻지 않는다", async () => {
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    const list = (await screen.findByText("회의 10시")).closest("[aria-live]") as HTMLElement;

    fireEvent.scroll(list, { target: { scrollTop: 0 } });
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(api.fetchOlderMessages).not.toHaveBeenCalled();
  });

  it("다시 열면 지난번 목록·메시지를 먼저 그리고 서버 값으로 바꾼다 (로딩 아이콘 없이)", async () => {
    const first = renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    await screen.findByText("회의 10시");
    first.unmount();

    // 이후 서버 응답은 늦게 온다고 치고, 그 전에 캐시로 화면이 채워지는지 본다
    api.fetchRooms.mockReturnValue(new Promise(() => {}));
    api.fetchMessages.mockReturnValue(new Promise(() => {}));
    renderPanel();
    expect(screen.queryByRole("status", { name: "불러오는 중" })).toBeNull();
    expect(screen.getByRole("button", { name: "공지 대화방 열기" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "공지 대화방 열기" }));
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
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    expect(api.fetchMessages).toHaveBeenCalledWith(1);
    expect(await screen.findByText("회의 10시")).toBeInTheDocument();
    expect(screen.getByText("박팀장")).toBeInTheDocument(); // 남의 메시지에는 이름이 붙는다

    const input = screen.getByRole("textbox", { name: "메시지 입력" });
    expect(screen.getByRole("button", { name: "보내기" })).toBeDisabled();
    await userEvent.type(input, "네 알겠습니다");
    await userEvent.click(screen.getByRole("button", { name: "보내기" }));
    expect(api.sendMessage).toHaveBeenCalledWith(1, "네 알겠습니다", null);
    expect(await screen.findByText("네 알겠습니다")).toBeInTheDocument();
    expect(input).toHaveValue("");

    // 목록으로 돌아가면 목록을 다시 읽는다
    await userEvent.click(screen.getByRole("button", { name: "대화 목록으로" }));
    expect(await screen.findByRole("button", { name: "공지 대화방 열기" })).toBeInTheDocument();
    expect(api.fetchRooms).toHaveBeenCalledTimes(2);
  });

  it("새 대화에서 동료를 고르면 1:1 방을 열어 들어간다", async () => {
    renderPanel();
    await screen.findByRole("button", { name: "공지 대화방 열기" });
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
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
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
    await screen.findByRole("button", { name: "공지 대화방 열기" });
    await userEvent.type(screen.getByRole("searchbox", { name: "대화방 검색" }), "대리");
    expect(screen.getByRole("button", { name: "이대리 대화방 열기" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "공지 대화방 열기" })).toBeNull();
    expect(screen.queryByRole("button", { name: "김직원 대화방 열기" })).toBeNull();
    await userEvent.type(screen.getByRole("searchbox", { name: "대화방 검색" }), "없음");
    expect(screen.getByText('"대리없음"에 맞는 대화방이 없습니다.')).toBeInTheDocument();
  });

  it("새 대화의 동료는 온라인 → 최근 접속 순이고, 이름·부서로 검색된다", async () => {
    renderPanel();
    await screen.findByRole("button", { name: "공지 대화방 열기" });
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
    expect(screen.getByRole("button", { name: "공지 대화방 열기" })).toBeInTheDocument();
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
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    await screen.findByText("회의 10시");
    expect(screen.getByText("공지 방에는 관리자·팀장만 글을 쓸 수 있습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "메시지 입력" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "대화 목록으로" }));
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    expect(await screen.findByRole("textbox", { name: "메시지 입력" })).toBeInTheDocument();
  });

  it("파일을 골라 보내면 첨부 API 로 가고, 받은 메시지는 파일 칩으로 그려져 눌러서 받을 수 있다", async () => {
    const file = new File(["%PDF-1.4"], "회의록.pdf", { type: "application/pdf" });
    api.sendAttachment.mockImplementation((_roomId: number, f: File, content: string) =>
      Promise.resolve({
        ...message(12, content || `📎 ${f.name}`, true),
        attachment: { filename: f.name, size: f.size, contentType: f.type, downloadUrl: "/api/intranet/chat/attachments/12/download" },
      }),
    );
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    await screen.findByText("회의 10시");

    // 파일을 고르면 칩이 보이고, 글 없이도 보낼 수 있다
    await userEvent.upload(screen.getByLabelText("파일 첨부"), file);
    expect(screen.getByText("회의록.pdf")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "보내기" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "보내기" }));
    expect(api.sendAttachment).toHaveBeenCalledWith(2, file, "", null);
    expect(api.sendMessage).not.toHaveBeenCalled();

    // 말풍선에 파일 이름·크기가 있고, 자동 본문("📎 이름")은 따로 적지 않는다
    const chip = await screen.findByRole("button", { name: "파일 받기: 회의록.pdf" });
    expect(chip).toBeInTheDocument();
    expect(screen.queryByText("📎 회의록.pdf")).toBeNull();
    // 보낸 뒤 칩은 사라진다
    expect(screen.queryByRole("button", { name: "첨부 취소" })).toBeNull();
  });

  it("고른 파일은 × 로 뺄 수 있고, 글과 함께 보내면 글도 같이 간다", async () => {
    const file = new File(["x"], "표.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    api.sendAttachment.mockImplementation((_roomId: number, f: File, content: string) =>
      Promise.resolve({ ...message(13, content, true), attachment: { filename: f.name, size: f.size, contentType: f.type, downloadUrl: "/x" } }),
    );
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    await screen.findByText("회의 10시");

    await userEvent.upload(screen.getByLabelText("파일 첨부"), file);
    await userEvent.click(screen.getByRole("button", { name: "첨부 취소" }));
    expect(screen.queryByText("표.xlsx")).toBeNull();
    expect(screen.getByRole("button", { name: "보내기" })).toBeDisabled();

    await userEvent.upload(screen.getByLabelText("파일 첨부"), file);
    await userEvent.type(screen.getByLabelText("메시지 입력"), "이번 분기 표입니다");
    await userEvent.click(screen.getByRole("button", { name: "보내기" }));
    expect(api.sendAttachment).toHaveBeenCalledWith(2, file, "이번 분기 표입니다", null);
    expect(await screen.findByText("이번 분기 표입니다")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "파일 받기: 표.xlsx" })).toBeInTheDocument();
  });

  it("사진 첨부는 말풍선에 바로 보이고, 누르면 크게 보기가 열리고 다시 누르면 닫힌다", async () => {
    client.fetchBlob.mockResolvedValue(new Blob(["png"], { type: "image/png" }));
    const createObjectURL = vi.fn(() => "blob:mock-image");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    api.fetchMessages.mockResolvedValue([
      { ...message(20, "📎 사진.png", false), attachment: { filename: "사진.png", size: 3, contentType: "image/png", downloadUrl: "/api/intranet/chat/attachments/20/download" } },
    ]);
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));

    const img = await screen.findByRole("img", { name: "사진.png" });
    expect(img).toHaveAttribute("src", "blob:mock-image");
    expect(client.fetchBlob).toHaveBeenCalledWith("/api/intranet/chat/attachments/20/download");
    // 자동 본문("📎 사진.png")은 사진 옆에 따로 적지 않는다
    expect(screen.queryByText("📎 사진.png")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "사진 크게 보기: 사진.png" }));
    const dialog = screen.getByRole("dialog", { name: "사진 크게 보기: 사진.png" });
    expect(within(dialog).getByRole("img", { name: "사진.png" })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "사진 닫기" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("설정에서 알림음을 끄면 브라우저에 저장된다", async () => {
    localStorage.removeItem("intranetChatSettings");
    renderPanel();
    await screen.findByRole("button", { name: "공지 대화방 열기" });
    await userEvent.click(screen.getByRole("button", { name: "채팅 설정" }));
    const sound = screen.getByRole("checkbox", { name: "새 메시지 알림음" });
    expect(sound).toBeChecked();
    await userEvent.click(sound);
    expect(sound).not.toBeChecked();
    expect(JSON.parse(localStorage.getItem("intranetChatSettings") ?? "{}")).toMatchObject({ sound: false });
    // 알림음을 끄면 소리 크기 바도 잠긴다
    expect(screen.getByRole("slider", { name: "알림음 소리 크기" })).toBeDisabled();
    // 다시 누르면 접히는 애니메이션이 끝난 뒤 사라진다
    await userEvent.click(screen.getByRole("button", { name: "채팅 설정 닫기" }));
    const box = sound.closest(".chat-settings")!;
    expect(box).toHaveClass("is-closing");
    // jsdom 에는 CSS animation 이 없어 React 가 'animationend' 대신 'webkitAnimationEnd' 를 듣는 경우가 있어 둘 다 쏜다
    fireEvent.animationEnd(box, { animationName: "chat-settings-out" });
    fireEvent(box, Object.assign(new Event("webkitAnimationEnd", { bubbles: true }), { animationName: "chat-settings-out" }));
    expect(screen.queryByRole("checkbox", { name: "새 메시지 알림음" })).toBeNull();
    localStorage.removeItem("intranetChatSettings");
  });

  it("소리 크기 바를 움직이면 0~1 로 저장된다", async () => {
    localStorage.removeItem("intranetChatSettings");
    renderPanel();
    await screen.findByRole("button", { name: "공지 대화방 열기" });
    await userEvent.click(screen.getByRole("button", { name: "채팅 설정" }));
    const slider = screen.getByRole("slider", { name: "알림음 소리 크기" }) as HTMLInputElement;
    expect(slider.value).toBe("80");
    fireEvent.change(slider, { target: { value: "35" } });
    expect(slider).toHaveAttribute("title", "알림음 소리 크기 35%");
    expect(JSON.parse(localStorage.getItem("intranetChatSettings") ?? "{}")).toMatchObject({ volume: 0.35 });
    localStorage.removeItem("intranetChatSettings");
  });

  it("대화방을 우클릭해 상단 고정하면 서버에 저장되고 서버가 준 순서로 고정 표시와 함께 올라가며, 고정 해제로 되돌린다", async () => {
    const another: ChatRoomSummary = { ...direct, id: 4, name: "이대리", otherUserId: 8 };
    api.fetchRooms.mockResolvedValue([company, direct, another]);
    api.setRoomPinned.mockResolvedValue(undefined);
    renderPanel();
    await screen.findByRole("button", { name: "이대리 대화방 열기" });
    const namesOf = () => screen.getAllByRole("button", { name: /대화방 열기$/ }).map((b) => b.getAttribute("aria-label"));
    expect(namesOf()).toEqual(["공지 대화방 열기", "김직원 대화방 열기", "이대리 대화방 열기"]);

    // 이대리 방 우클릭 → 상단 고정. 서버가 고정을 반영한 순서로 목록을 돌려준다
    api.fetchRooms.mockResolvedValue([company, { ...another, pinned: true }, direct]);
    fireEvent.contextMenu(screen.getByRole("button", { name: "이대리 대화방 열기" }), { clientX: 100, clientY: 100 });
    await userEvent.click(screen.getByRole("menuitem", { name: "상단 고정" }));
    expect(api.setRoomPinned).toHaveBeenCalledWith(4, true);
    await waitFor(() => expect(namesOf()).toEqual(["공지 대화방 열기", "이대리 대화방 열기", "김직원 대화방 열기"]));
    const pinnedRow = screen.getByRole("button", { name: "이대리 대화방 열기" });
    expect(within(pinnedRow).getByLabelText("상단 고정됨")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();

    // 전체 방은 우클릭해도 메뉴가 없다
    fireEvent.contextMenu(screen.getByRole("button", { name: "공지 대화방 열기" }));
    expect(screen.queryByRole("menu")).toBeNull();

    // 고정 해제
    api.fetchRooms.mockResolvedValue([company, direct, another]);
    fireEvent.contextMenu(pinnedRow, { clientX: 100, clientY: 100 });
    await userEvent.click(screen.getByRole("menuitem", { name: "고정 해제" }));
    expect(api.setRoomPinned).toHaveBeenCalledWith(4, false);
    await waitFor(() => expect(namesOf()).toEqual(["공지 대화방 열기", "김직원 대화방 열기", "이대리 대화방 열기"]));
    expect(screen.queryByLabelText("상단 고정됨")).toBeNull();
  });

  it("내 메시지는 ⋯ 메뉴로 고치고 지울 수 있고, 직원에게 남의 메시지 ⋯ 버튼은 없다", async () => {
    api.fetchMessages.mockResolvedValue([
      message(10, "회의 10시", false),
      { ...message(11, "네 알겠습니다", true), createdAt: new Date().toISOString() },
      { ...message(12, "어제 보낸 글", true), createdAt: new Date(Date.now() - 6 * 60 * 1000).toISOString() },
    ]);
    api.editMessage.mockImplementation((id: number, content: string) => Promise.resolve({ ...message(id, content, true), editedAt: "2026-09-12T09:05:00" }));
    api.deleteMessage.mockImplementation((id: number) => Promise.resolve({ ...message(id, "삭제된 메시지입니다", true), deleted: true }));
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPanel(undefined, false);
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    await screen.findByText("네 알겠습니다");
    expect(screen.queryByRole("button", { name: "메시지 메뉴 열기: 회의 10시" })).toBeNull();

    // 수정: 메뉴 → 본문 입력 → 저장. 서버가 준 메시지로 바뀌고 "수정됨" 이 붙는다
    await userEvent.click(screen.getByRole("button", { name: "메시지 메뉴 열기: 네 알겠습니다" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "수정" }));
    const box = screen.getByRole("textbox", { name: "메시지 수정" });
    expect(box).toHaveValue("네 알겠습니다");
    await userEvent.clear(box);
    await userEvent.type(box, "네, 알겠습니다!");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(api.editMessage).toHaveBeenCalledWith(11, "네, 알겠습니다!");
    expect(await screen.findByText("네, 알겠습니다!")).toBeInTheDocument();
    expect(screen.getByText(/수정됨/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "메시지 수정" })).toBeNull();

    // 우클릭으로도 같은 메뉴가 열리고, 삭제는 확인을 거쳐 자리표시 문구로 바뀐다
    fireEvent.contextMenu(screen.getByText("네, 알겠습니다!"), { clientX: 50, clientY: 50 });
    await userEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(api.deleteMessage).toHaveBeenCalledWith(11);
    expect(await screen.findByText("삭제된 메시지입니다")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /메시지 메뉴 열기: 네, 알겠습니다!/ })).toBeNull();

    // 보낸 지 5분이 지난 메시지는 삭제만 할 수 있다
    await userEvent.click(screen.getByRole("button", { name: "메시지 메뉴 열기: 어제 보낸 글" }));
    expect(screen.queryByRole("menuitem", { name: "수정" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "삭제" })).toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it("관리자는 남의 메시지도 지울 수 있지만 고칠 수는 없다", async () => {
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false)]);
    api.deleteMessage.mockImplementation((id: number) => Promise.resolve({ ...message(id, "삭제된 메시지입니다", false), deleted: true }));
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPanel(undefined, true);
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    await screen.findByText("회의 10시");
    await userEvent.click(screen.getByRole("button", { name: "메시지 메뉴 열기: 회의 10시" }));
    expect(screen.queryByRole("menuitem", { name: "수정" })).toBeNull();
    await userEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
    expect(confirmSpy.mock.calls[0][0]).toContain("박팀장 님이 보낸");
    expect(api.deleteMessage).toHaveBeenCalledWith(10);
    expect(await screen.findByText("삭제된 메시지입니다")).toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it("상대 메시지를 우클릭해 답장하면 입력창 위에 원본 요약이 뜨고, 보낸 답장은 원본 인용과 함께 그려진다", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false), { ...message(11, "네 알겠습니다", true), createdAt: new Date().toISOString() }]);
    api.sendMessage.mockImplementation((_roomId: number, content: string, replyToId: number | null) =>
      Promise.resolve({ ...message(12, content, true), replyTo: replyToId === null ? null : { id: replyToId, senderName: "박팀장", content: "회의 10시", deleted: false } }),
    );
    renderPanel(undefined, false);
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    await screen.findByText("회의 10시");

    // 내 메시지 메뉴에는 답장이 없다
    fireEvent.contextMenu(screen.getByText("네 알겠습니다"), { clientX: 50, clientY: 50 });
    expect(screen.queryByRole("menuitem", { name: "답장" })).toBeNull();
    // 직원은 남의 메시지를 지울 수 없으니 답장만 보인다
    fireEvent.contextMenu(screen.getByText("회의 10시"), { clientX: 50, clientY: 50 });
    expect(screen.queryByRole("menuitem", { name: "삭제" })).toBeNull();
    await userEvent.click(screen.getByRole("menuitem", { name: "답장" }));
    expect(screen.getByText("박팀장에게 답장")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "메시지 입력" })).toHaveAttribute("placeholder", "답장 입력");

    // × 로 접었다가 다시 고르고, 보내면 원본 id 가 함께 간다
    await userEvent.click(screen.getByRole("button", { name: "답장 취소" }));
    expect(screen.queryByText("박팀장에게 답장")).toBeNull();
    fireEvent.contextMenu(screen.getByText("회의 10시"), { clientX: 50, clientY: 50 });
    await userEvent.click(screen.getByRole("menuitem", { name: "답장" }));
    await userEvent.type(screen.getByRole("textbox", { name: "메시지 입력" }), "10시 5분에 갈게요{Enter}");
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledWith(2, "10시 5분에 갈게요", 10));
    expect(await screen.findByText("10시 5분에 갈게요")).toBeInTheDocument();
    expect(screen.queryByText("박팀장에게 답장")).toBeNull();

    // 말풍선 안의 원본 인용을 누르면 원본 줄로 옮겨 가 잠깐 밝힌다
    await userEvent.click(screen.getByRole("button", { name: "답장 원본 보기: 회의 10시" }));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(document.querySelector('[data-message-id="10"]')).toHaveClass("is-highlighted");
  });

  it("답장 원본이 화면보다 오래됐으면 이전 페이지를 받아서 옮겨 간다", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const window50 = Array.from({ length: 50 }, (_, i) => message(101 + i, `메시지 ${101 + i}`, false));
    window50[49] = { ...window50[49], replyTo: { id: 60, senderName: "박팀장", content: "아주 오래된 이야기", deleted: false } };
    api.fetchMessages.mockResolvedValue(window50);
    api.fetchOlderMessages.mockResolvedValue([message(60, "아주 오래된 이야기", false)]);
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    await screen.findByText("메시지 150");

    await userEvent.click(screen.getByRole("button", { name: "답장 원본 보기: 아주 오래된 이야기" }));
    await waitFor(() => expect(api.fetchOlderMessages).toHaveBeenCalledWith(1, 101));
    await waitFor(() => expect(document.querySelector('[data-message-id="60"]')).toHaveClass("is-highlighted"));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it("내 메시지 옆에 아직 안 읽은 사람 수가 보이고, 상대가 읽으면 사라진다", async () => {
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false), { ...message(11, "확인 부탁드려요", true), unreadBy: 1 }]);
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    await screen.findByText("확인 부탁드려요");
    expect(screen.getByLabelText("안 읽음 1")).toHaveTextContent("1");

    // 상대가 읽으면 서버가 이 방 신호를 보내고, 다시 받은 창에서 숫자가 빠진다
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false), { ...message(11, "확인 부탁드려요", true), unreadBy: 0 }]);
    emitChatChanged([2]);
    await waitFor(() => expect(screen.queryByLabelText("안 읽음 1")).toBeNull());
  });

  it("돋보기로 단어를 찾으면 결과가 뜨고, 결과를 누르면 그 메시지로 옮겨 간다", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false), message(12, "장소는 3층 회의실", false)]);
    api.searchMessages.mockImplementation((_roomId: number, q: string) => Promise.resolve(q === "3층" ? [message(12, "장소는 3층 회의실", false)] : []));
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    await screen.findByText("회의 10시");

    await userEvent.click(screen.getByRole("button", { name: "대화 검색" }));
    const box = screen.getByRole("textbox", { name: "메시지 검색어" });
    await userEvent.type(box, "없는 말{Enter}");
    expect(await screen.findByText("검색 결과가 없습니다.")).toBeInTheDocument();
    expect(api.searchMessages).toHaveBeenCalledWith(2, "없는 말");

    await userEvent.clear(box);
    await userEvent.type(box, "3층{Enter}");
    const result = await screen.findByRole("button", { name: "검색 결과로 이동: 장소는 3층 회의실" });
    expect(screen.getByText("검색 결과 1건")).toBeInTheDocument();
    // 찾은 단어는 밝혀 보인다
    expect(within(result).getByText("3층").tagName).toBe("MARK");
    await userEvent.click(result);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(screen.getByText("장소는 3층 회의실").closest(".chat-message-row")).toHaveClass("is-highlighted");

    // × 로 닫으면 검색 줄이 사라진다
    await userEvent.click(screen.getByRole("button", { name: "검색 닫기" }));
    expect(screen.queryByRole("textbox", { name: "메시지 검색어" })).toBeNull();
  });

  it("폴링에서 바뀐 게 없다(304 → null)고 오면 화면을 그대로 둔다", async () => {
    api.fetchMessages.mockResolvedValueOnce([message(10, "회의 10시", false)]).mockResolvedValue(null);
    renderPanel(undefined, true, 20);
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    expect(await screen.findByText("회의 10시")).toBeInTheDocument();
    await waitFor(() => expect(api.fetchMessages.mock.calls.length).toBeGreaterThanOrEqual(3));
    expect(screen.getByText("회의 10시")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "불러오는 중" })).toBeNull();
  });

  it("STAR Bot 알림 방은 로봇 아바타와 '알림 봇' 표시가 있고 답장 입력창이 없다", async () => {
    const botRoom: ChatRoomSummary = { ...direct, id: 9, name: "STAR Bot", otherUserId: 99, otherOnline: false, otherLastSeenAt: null, lastMessage: "📝 휴가 신청", bot: true };
    api.fetchRooms.mockResolvedValue([company, botRoom]);
    api.fetchMessages.mockResolvedValue([{ ...message(30, "[알림]\n휴가 1차 승인\n승인자: 팀장 박팀장\n휴가 종류: 연차\n일자: 2026-10-05 (1일)", false), senderName: "STAR Bot" }]);
    renderPanel(undefined, false);
    const row = await screen.findByRole("button", { name: "STAR Bot 대화방 열기" });
    expect(row.querySelector("img")).toHaveAttribute("src", expect.stringContaining("bot_avatar")); // 봇 아바타 사진
    await userEvent.click(row);
    expect(await screen.findByText("알림 봇")).toBeInTheDocument();
    // "[알림]" 머리말은 파란 굵은 글씨, 나머지 본문은 그대로
    const prefix = screen.getByText("[알림]");
    expect(prefix).toHaveStyle({ color: "var(--color-primary)" });
    expect(prefix).toHaveStyle({ display: "block" }); // 머리말이 한 줄을 차지한다
    expect(screen.getByText(/^휴가 1차 승인/)).toBeInTheDocument();
    expect(screen.getByText(/^휴가 1차 승인/).textContent?.startsWith("[알림]휴가 1차 승인")).toBe(true); // 머리말과 제목 사이에 남는 공백·줄바꿈이 없다
    expect(screen.getByText(/승인자: 팀장 박팀장/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "메시지 입력" })).toBeNull();
    expect(screen.getByText(/답장은 할 수 없습니다/)).toBeInTheDocument();
  });

  it("옛 양식([알림] 제목)의 봇 알림도 제목 앞에 공백 없이 보인다", async () => {
    const botRoom: ChatRoomSummary = { ...direct, id: 9, name: "STAR Bot", otherUserId: 99, lastMessage: "x", bot: true };
    api.fetchRooms.mockResolvedValue([company, botRoom]);
    api.fetchMessages.mockResolvedValue([{ ...message(31, "[알림] 휴가 신청 승인\n신청자: 김직원", false), senderName: "STAR Bot" }]);
    renderPanel(undefined, false);
    await userEvent.click(await screen.findByRole("button", { name: "STAR Bot 대화방 열기" }));
    // 말풍선 전체 글자: 머리말 바로 뒤에 공백 없이 제목이 온다
    const bubble = await screen.findByText(/^휴가 신청 승인/);
    expect(bubble.textContent).toBe("[알림]휴가 신청 승인\n신청자: 김직원");
  });

  it("관리자에게는 공지 방 입력창이 그대로 보인다", async () => {
    renderPanel(undefined, true);
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    expect(await screen.findByRole("textbox", { name: "메시지 입력" })).toBeInTheDocument();
    expect(screen.queryByText("공지 방에는 관리자·팀장만 글을 쓸 수 있습니다.")).toBeNull();
  });

  it("팀장(announcer)에게도 공지 방 입력창이 보인다", async () => {
    render(
      <MemoryRouter>
        <IntranetChatPanel roomsPollMs={1e9} messagesPollMs={1e9} admin={false} announcer />
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    expect(await screen.findByRole("textbox", { name: "메시지 입력" })).toBeInTheDocument();
  });
});

describe("IntranetChatPanel STAR Bot 방 읽음 연동", () => {
  const botRoom: ChatRoomSummary = { ...direct, id: 9, name: "STAR Bot", otherUserId: 99, lastMessage: "x", bot: true, unreadCount: 1 };
  const listener = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    resetChatCaches();
    api.fetchRooms.mockResolvedValue([company, direct, botRoom]);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, listener);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, listener);
  });

  it("STAR Bot 방 메시지를 받아 오면 서버가 휴가 알림도 읽음 처리하므로 왼쪽 알림 카드에 다시 읽으라고 알린다", async () => {
    api.fetchMessages.mockResolvedValue([{ ...message(41, "[알림]\n휴가 신청 승인", false), senderName: "STAR Bot" }]);
    renderPanel(undefined, false);
    await userEvent.click(await screen.findByRole("button", { name: "STAR Bot 대화방 열기" }));
    await waitFor(() => expect(listener).toHaveBeenCalledTimes(1));
    expect(api.fetchMessages).toHaveBeenCalledWith(9);
  });

  it("일반 1:1 방에서는 알리지 않는다", async () => {
    api.fetchMessages.mockResolvedValue([message(42, "점심 같이 먹어요", false)]);
    renderPanel(undefined, false);
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    expect(await screen.findByText("점심 같이 먹어요")).toBeInTheDocument();
    expect(listener).not.toHaveBeenCalled();
  });

  it("바뀐 게 없어 서버가 304 로 답하면(null) 알리지 않는다", async () => {
    api.fetchMessages.mockResolvedValue(null);
    renderPanel(undefined, false);
    await userEvent.click(await screen.findByRole("button", { name: "STAR Bot 대화방 열기" }));
    await waitFor(() => expect(api.fetchMessages).toHaveBeenCalledWith(9));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("IntranetChatPanel 실시간 신호", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChatCaches();
    resetFakeStream();
    api.fetchRooms.mockResolvedValue([company, direct]);
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false)]);
    return () => resetFakeStream();
  });

  it("목록 화면에서는 어느 방의 신호든 목록을 바로 다시 읽는다", async () => {
    renderPanel();
    await screen.findByRole("button", { name: "공지 대화방 열기" });
    expect(api.fetchRooms).toHaveBeenCalledTimes(1);

    emitChatChanged([2]);
    await waitFor(() => expect(api.fetchRooms).toHaveBeenCalledTimes(2));
    emitChatChanged([]);
    await waitFor(() => expect(api.fetchRooms).toHaveBeenCalledTimes(3));
  });

  it("방 화면에서는 그 방 신호와 방 번호 없는 신호에 메시지를 다시 읽고, 다른 방 신호에는 목록(안 읽은 수)만 읽는다", async () => {
    renderPanel();
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    await screen.findByText("회의 10시");
    expect(api.fetchMessages).toHaveBeenCalledTimes(1);
    const roomCalls = api.fetchRooms.mock.calls.length;

    // 보고 있는 방만 바뀐 신호: 메시지만 읽고 목록은 읽지 않는다
    api.fetchMessages.mockResolvedValue([message(10, "회의 10시", false), message(12, "장소는 3층", false)]);
    emitChatChanged([1]);
    expect(await screen.findByText("장소는 3층")).toBeInTheDocument();
    expect(api.fetchRooms).toHaveBeenCalledTimes(roomCalls);

    // 다른 방 신호: 메시지는 그대로, 목록을 읽어 다른 방의 안 읽은 수를 맞춘다
    emitChatChanged([2]);
    await waitFor(() => expect(api.fetchRooms).toHaveBeenCalledTimes(roomCalls + 1));
    expect(api.fetchMessages).toHaveBeenCalledTimes(2);

    // 재연결 뒤 전체 재조회(방 번호 없음)에는 둘 다 읽는다
    emitChatChanged([]);
    await waitFor(() => expect(api.fetchMessages).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(api.fetchRooms).toHaveBeenCalledTimes(roomCalls + 2));
  });

  it("방 안에 있을 때 다른 방에 새 메시지가 오면 버튼 배지(보고 있는 방 제외)와 뒤로 가기 숫자로 알린다", async () => {
    const onUnread = vi.fn();
    renderPanel(onUnread);
    await userEvent.click(await screen.findByRole("button", { name: "김직원 대화방 열기" }));
    await screen.findByText("회의 10시");
    // 공지 방의 안 읽은 3건이 뒤로 가기 버튼에 붙는다
    expect(screen.getByRole("button", { name: "대화 목록으로" })).toHaveAccessibleDescription("다른 대화방에 안 읽은 메시지 3건");

    // 김직원 방(보고 있는 방)에도 안 읽은 수가 잠깐 잡혀 있지만 세지 않는다. 다른 방이 늘면 버튼에 알린다
    onUnread.mockClear();
    api.fetchRooms.mockResolvedValue([{ ...company, unreadCount: 5 }, { ...direct, unreadCount: 2 }]);
    emitChatChanged([1]);
    await waitFor(() => expect(onUnread).toHaveBeenCalledWith({ messages: 5 }));
    expect(screen.getByRole("button", { name: "대화 목록으로" })).toHaveAccessibleDescription("다른 대화방에 안 읽은 메시지 5건");
  });

  it("연결돼 있으면 메시지를 짧은 간격으로 폴링하지 않는다", async () => {
    await act(async () => setFakeStreamStatus("open"));
    renderPanel(undefined, true, 50);
    await userEvent.click(await screen.findByRole("button", { name: "공지 대화방 열기" }));
    await screen.findByText("회의 10시");
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(api.fetchMessages).toHaveBeenCalledTimes(1);

    // 끊기면 원래 간격으로 돌아간다
    await act(async () => setFakeStreamStatus("connecting"));
    await waitFor(() => expect(api.fetchMessages.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it("탭이 너무 많아 실시간 연결이 멈추면 목록 위에 안내한다", async () => {
    await act(async () => setFakeStreamStatus("limited"));
    renderPanel();
    expect(await screen.findByText(/다른 탭이 많이 열려 있어 이 탭의 실시간 알림을 멈췄습니다/)).toBeInTheDocument();
  });
});
