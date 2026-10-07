import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CareerApplication } from "../../api/careers";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => <div role="status" aria-label="불러오는 중" /> }));
const api = vi.hoisted(() => ({ fetchApplications: vi.fn(), updateApplicationStatus: vi.fn(), fetchTestReview: vi.fn(), deleteApplication: vi.fn(), fetchCareerScope: vi.fn() }));
vi.mock("../../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/careers")>();
  return { ...actual, fetchApplications: api.fetchApplications, updateApplicationStatus: api.updateApplicationStatus, fetchTestReview: api.fetchTestReview, deleteApplication: api.deleteApplication, fetchCareerScope: api.fetchCareerScope };
});
const client = vi.hoisted(() => ({ downloadFile: vi.fn() }));
vi.mock("../../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/client")>();
  return { ...actual, downloadFile: client.downloadFile };
});

import { CareerApplicationAdminPage } from "./CareerApplicationAdminPage";

const row: CareerApplication = {
  id: 7,
  postingGroup: "develop",
  postingId: "backend-engineer",
  postingTitle: "백엔드 개발자 (Spring Boot)",
  postingDeadline: null,
  applicantName: "홍지원",
  applicantEmail: "me@star.com",
  applicantPhone: "010-1234-5678",
  message: "잘 부탁드립니다",
  originalFilename: "이력서.pdf",
  fileSize: 2048,
  contentType: "application/pdf",
  downloadUrl: "/api/intranet/careers/applications/7/download",
  resumePurgedAt: null,
  status: "RECEIVED",
  notifiedAt: null,
  createdAt: "2026-09-22T10:30:00",
  test: { requiredCorrect: 3, requiredTotal: 3, bonusScore: 4, bonusTotal: 5, submittedAt: "2026-09-22T10:50:00", seconds: 754, failReason: null },
};

describe("CareerApplicationAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchApplications.mockResolvedValue({ content: [row], page: 0, size: 10, totalElements: 1, totalPages: 1 });
    api.updateApplicationStatus.mockImplementation((_id: number, status: string, sendMail?: boolean) =>
      Promise.resolve({ ...row, status, notifiedAt: sendMail ? "2026-09-23T09:00:00" : null, resultMailStatus: sendMail ? "SENT" : null }),
    );
    client.downloadFile.mockResolvedValue(undefined);
    api.fetchCareerScope.mockResolvedValue({ all: true, groups: ["develop", "operate", "business"] });
    render(
      <MemoryRouter>
        <CareerApplicationAdminPage />
      </MemoryRouter>,
    );
  });

  it("지원서를 표로 보여주고, 이력서를 받고, 상태를 바꾼다", async () => {
    expect(api.fetchApplications).toHaveBeenCalledWith(null, 0);
    const table = await screen.findByRole("table");
    expect(within(table).getByText("백엔드 개발자 (Spring Boot)")).toBeInTheDocument();
    // 접수일은 날짜 아래 시간, 지원자는 이름 아래 연락처
    expect(within(table).getByText("2026.09.22")).toBeInTheDocument();
    expect(within(table).getByText("10:30")).toBeInTheDocument();
    expect(within(table).queryByRole("columnheader", { name: "연락처" })).toBeNull();
    expect(within(table).getByText("010-1234-5678")).toBeInTheDocument();
    // 이메일은 펼치기 전에는 보이지 않는다 (펼친 내용에만)
    expect(within(table).queryByText("me@star.com")).toBeNull();

    // 첨부 표시는 이모티콘이 아니라 클립 그림
    expect(screen.queryByText(/📎/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "이력서 받기: 이력서.pdf" }));
    expect(client.downloadFile).toHaveBeenCalledWith("/api/intranet/careers/applications/7/download", "이력서.pdf");

    // 줄(카드) 어디를 눌러도 펼쳐지고, 다시 누르면 접힌다. 이름 버튼으로도 된다
    await userEvent.click(within(table).getByText("백엔드 개발자 (Spring Boot)"));
    expect(screen.getByText("잘 부탁드립니다")).toBeInTheDocument();
    await userEvent.click(within(table).getByText("백엔드 개발자 (Spring Boot)"));
    expect(screen.queryByText("잘 부탁드립니다")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "홍지원 지원서 펼치기" }));
    expect(screen.getByText("이메일")).toBeInTheDocument();
    expect(screen.getByText("me@star.com")).toBeInTheDocument();
    expect(screen.getByText("추가 코멘트")).toBeInTheDocument();
    expect(screen.getByText("잘 부탁드립니다")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("combobox", { name: "홍지원 상태" }));
    await userEvent.click(screen.getByRole("option", { name: "불합격" }));
    // 상태만 저장한다 (메일은 결과 메일 칸의 버튼으로 따로)
    expect(api.updateApplicationStatus).toHaveBeenCalledWith(7, "REJECTED", false);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "홍지원 상태" })).toHaveTextContent("불합격"));
  });

  it("합격으로 바꾸면 묻지 않고 상태만 저장하고, 결과 메일 칸에 보내기 버튼이 생긴다. 보내면 발송 완료로 바뀐다", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    await screen.findByText("백엔드 개발자 (Spring Boot)");
    // 결과 전에는 안내만
    expect(screen.getByText("결과 확정 후")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: "홍지원 상태" }));
    await userEvent.click(screen.getByRole("option", { name: "합격" }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(api.updateApplicationStatus).toHaveBeenCalledWith(7, "ACCEPTED", false);

    const send = await screen.findByRole("button", { name: "홍지원에게 합격 메일 보내기" });
    await userEvent.click(send);
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("홍지원님에게 \"합격\" 결과 안내 메일"));
    expect(api.updateApplicationStatus).toHaveBeenLastCalledWith(7, "ACCEPTED", true);
    await waitFor(() => expect(screen.getByText("발송 완료 09.23")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /메일 보내기/ })).not.toBeInTheDocument();

    // 발송 완료 위에 커서를 올리면 같은 자리에 지원서 삭제가 나오고, 확인하면 지운다
    api.deleteApplication.mockResolvedValue(undefined);
    confirmSpy.mockReturnValue(true);
    await userEvent.hover(screen.getByText("발송 완료 09.23"));
    await userEvent.click(screen.getByRole("button", { name: "홍지원 지원서 삭제" }));
    expect(confirmSpy).toHaveBeenLastCalledWith(expect.stringContaining("홍지원님의 지원서와 이력서를 지울까요"));
    await waitFor(() => expect(api.deleteApplication).toHaveBeenCalledWith(7));
    await waitFor(() => expect(screen.queryByText("발송 완료 09.23")).toBeNull());
    confirmSpy.mockRestore();
  });

  it("보내기 확인창에서 취소하면 메일을 보내지 않고 버튼이 남는다", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    await screen.findByText("백엔드 개발자 (Spring Boot)");
    await userEvent.click(screen.getByRole("combobox", { name: "홍지원 상태" }));
    await userEvent.click(screen.getByRole("option", { name: "불합격" }));
    expect(api.updateApplicationStatus).toHaveBeenCalledWith(7, "REJECTED", false);
    await userEvent.click(await screen.findByRole("button", { name: "홍지원에게 불합격 메일 보내기" }));
    expect(api.updateApplicationStatus).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "홍지원에게 불합격 메일 보내기" })).toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it("펼친 줄에서 문항별 답안을 열면 지원자의 답과 정답을 보여준다", async () => {
    api.fetchTestReview.mockResolvedValue({
      startedAt: "2026-09-22T10:37:26",
      submittedAt: "2026-09-22T10:50:00",
      seconds: 754,
      passed: true,
      failReason: null,
      requiredCorrect: 3,
      requiredTotal: 3,
      bonusScore: 4,
      bonusTotal: 5,
      items: [
        { id: 11, question: "보안 문항", choices: ["공유한다", "보고한다"], required: true, points: 1, answerIndex: 1, correctIndex: 1, correct: true },
        { id: 12, question: "수열 문항", choices: ["40", "42"], required: false, points: 1, answerIndex: 0, correctIndex: 1, correct: false },
      ],
    });
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "홍지원 지원서 펼치기" }));
    expect(screen.getByText("필수 3/3 · 가산점 4/5 · 12분 34초")).toBeInTheDocument();
    // 버튼을 누를 때 읽는다
    expect(api.fetchTestReview).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "문항별 답안 보기" }));
    expect(api.fetchTestReview).toHaveBeenCalledWith(7);
    const list = await screen.findByRole("list", { name: "홍지원 적성검사 답안" });
    const items = within(list).getAllByRole("listitem").filter((li) => li.parentElement === list);
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("보안 문항")).toBeInTheDocument();
    expect(within(items[0]).getByText("필수")).toBeInTheDocument();
    expect(within(items[0]).getByText("정답")).toBeInTheDocument();
    expect(within(items[1]).getByText("가산점 +1")).toBeInTheDocument();
    expect(within(items[1]).getByText("오답")).toBeInTheDocument();
    // 틀린 문항: 고른 보기(40)는 지원자 선택, 정답(42)은 정답 보기로 표시
    expect(within(items[1]).getByText("지원자 선택")).toBeInTheDocument();
    expect(within(items[1]).getByText("정답 보기")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "문항별 답안 닫기" }));
    expect(screen.queryByRole("list", { name: "홍지원 적성검사 답안" })).toBeNull();
  });

  it("상태 필터를 고르면 그 상태만 다시 읽는다", async () => {
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("combobox", { name: "상태별 보기" }));
    await userEvent.click(screen.getByRole("option", { name: "합격" }));
    await waitFor(() => expect(api.fetchApplications).toHaveBeenLastCalledWith("ACCEPTED", 0));
  });
});

describe("CareerApplicationAdminPage 이력서 보관 기간", () => {
  it("보관 기간이 지나 이력서를 지운 지원서는 받기 버튼 대신 삭제됨으로 보인다", async () => {
    vi.clearAllMocks();
    api.fetchApplications.mockResolvedValue({
      content: [{ ...row, status: "REJECTED", downloadUrl: null, resumePurgedAt: "2026-09-30T04:35:00" }],
      page: 0, size: 10, totalElements: 1, totalPages: 1,
    });
    render(
      <MemoryRouter>
        <CareerApplicationAdminPage />
      </MemoryRouter>,
    );
    const table = await screen.findByRole("table");
    expect(within(table).getByText("이력서.pdf (보관 기간이 지나 삭제됨)")).toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: /이력서 받기/ })).toBeNull();
  });
});

// 화면을 그리기 전에 목록·권한 응답을 바꿔야 하는 경우 (위 묶음은 beforeEach 에서 바로 그린다)
describe("CareerApplicationAdminPage 상태별 화면", () => {
  function renderPage() {
    return render(
      <MemoryRouter>
        <CareerApplicationAdminPage />
      </MemoryRouter>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    api.fetchApplications.mockResolvedValue({ content: [row], page: 0, size: 10, totalElements: 1, totalPages: 1 });
    api.updateApplicationStatus.mockImplementation((_id: number, status: string, sendMail?: boolean) =>
      Promise.resolve({ ...row, status, notifiedAt: sendMail ? "2026-09-23T09:00:00" : null, resultMailStatus: sendMail ? "SENT" : null }),
    );
    api.fetchCareerScope.mockResolvedValue({ all: true, groups: ["develop", "operate", "business"] });
  });

  it("목록을 못 읽으면 다시 시도할 수 있다", async () => {
    api.fetchApplications.mockRejectedValueOnce(new Error("network"));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("맡은 직군이 없는 팀장에게는 그 사실을 알린다", async () => {
    api.fetchCareerScope.mockResolvedValue({ all: false, groups: [] });
    api.fetchApplications.mockResolvedValue({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    renderPage();
    expect(await screen.findByText(/우리 팀이 맡은 채용 직군이 없어/)).toBeInTheDocument();
  });

  // 결과 메일을 보낸 지원서의 결과를 바꾸면 묻고, 발송 기록이 지워져 다시 보낼 수 있다. 실패한 메일은 다시 보내기
  it("메일을 보낸 결과를 바꾸면 확인을 받고, 실패한 메일은 다시 보낼 수 있다", async () => {
    const sent = { ...row, status: "ACCEPTED", notifiedAt: "2026-09-23T09:00:00", resultMailStatus: "SENT" };
    api.fetchApplications.mockResolvedValue({ content: [sent], page: 0, size: 10, totalElements: 1, totalPages: 1 });
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValueOnce(false);
    renderPage();
    await userEvent.click(await screen.findByRole("combobox", { name: `${row.applicantName} 상태` }));
    await userEvent.click(screen.getByRole("option", { name: "불합격" }));
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("이미 \"합격\" 결과 메일을 보냈습니다"));
    expect(api.updateApplicationStatus).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it("발송에 실패한 결과 메일은 다시 보내기 버튼이 나오고, 탈퇴한 지원자에게는 보낼 수 없다", async () => {
    const failed = { ...row, id: 1, status: "ACCEPTED", resultMailStatus: "FAILED" };
    const withdrawn = { ...row, id: 2, status: "REJECTED", applicantName: "탈퇴한 지원자", withdrawn: true, downloadUrl: null };
    api.fetchApplications.mockResolvedValue({ content: [failed, withdrawn], page: 0, size: 10, totalElements: 2, totalPages: 1 });
    renderPage();
    expect(await screen.findByRole("button", { name: /다시 보내기 \(지난번 발송 실패\)/ })).toBeInTheDocument();
    expect(screen.getByText("발송 불가")).toBeInTheDocument();
    expect(screen.getByText("탈퇴")).toBeInTheDocument();
    expect(screen.getByText(/지원자 탈퇴로 삭제됨/)).toBeInTheDocument();
  });

  it("상태 필터로 보는 중에 다른 상태로 바꾸면 목록에서 빠진다", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("combobox", { name: "상태별 보기" }));
    await userEvent.click(screen.getByRole("option", { name: "접수" }));
    await waitFor(() => expect(api.fetchApplications).toHaveBeenLastCalledWith("RECEIVED", 0));
    api.fetchApplications.mockResolvedValue({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    await userEvent.click(await screen.findByRole("combobox", { name: `${row.applicantName} 상태` }));
    await userEvent.click(screen.getByRole("option", { name: "합격" }));
    expect(await screen.findByText("접수된 지원서가 없습니다.")).toBeInTheDocument();
  });
});
