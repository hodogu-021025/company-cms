import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CareerApplication } from "../../api/careers";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => <div role="status" aria-label="불러오는 중" /> }));
const api = vi.hoisted(() => ({ fetchApplications: vi.fn(), updateApplicationStatus: vi.fn() }));
vi.mock("../../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/careers")>();
  return { ...actual, fetchApplications: api.fetchApplications, updateApplicationStatus: api.updateApplicationStatus };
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
  downloadUrl: "/api/admin/careers/applications/7/download",
  status: "RECEIVED",
  notifiedAt: null,
  createdAt: "2026-09-22T10:30:00",
  test: { requiredCorrect: 3, requiredTotal: 3, bonusScore: 4, bonusTotal: 5, submittedAt: "2026-09-22T10:50:00", seconds: 754, failReason: null },
};

describe("CareerApplicationAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchApplications.mockResolvedValue([row]);
    api.updateApplicationStatus.mockImplementation((_id: number, status: string, sendMail?: boolean) => Promise.resolve({ ...row, status, notifiedAt: sendMail ? "2026-09-23T09:00:00" : null }));
    client.downloadFile.mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <CareerApplicationAdminPage />
      </MemoryRouter>,
    );
  });

  it("지원서를 표로 보여주고, 이력서를 받고, 상태를 바꾼다", async () => {
    expect(api.fetchApplications).toHaveBeenCalledWith(null);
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
    expect(client.downloadFile).toHaveBeenCalledWith("/api/admin/careers/applications/7/download", "이력서.pdf");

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
    await userEvent.click(screen.getByRole("option", { name: "검토 중" }));
    // 검토 중은 결과가 아니라 묻지 않고 메일 없이 저장한다
    expect(api.updateApplicationStatus).toHaveBeenCalledWith(7, "REVIEWING", false);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "홍지원 상태" })).toHaveTextContent("검토 중"));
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
    await waitFor(() => expect(screen.getByText("발송 완료")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /메일 보내기/ })).not.toBeInTheDocument();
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

  it("상태 필터를 고르면 그 상태만 다시 읽는다", async () => {
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("combobox", { name: "상태별 보기" }));
    await userEvent.click(screen.getByRole("option", { name: "합격" }));
    await waitFor(() => expect(api.fetchApplications).toHaveBeenLastCalledWith("ACCEPTED"));
  });
});
