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
  applicantName: "홍지원",
  applicantEmail: "me@star.com",
  applicantPhone: "010-1234-5678",
  message: "잘 부탁드립니다",
  originalFilename: "이력서.pdf",
  fileSize: 2048,
  contentType: "application/pdf",
  downloadUrl: "/api/admin/careers/applications/7/download",
  status: "RECEIVED",
  createdAt: "2026-09-22T10:30:00",
};

describe("CareerApplicationAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchApplications.mockResolvedValue([row]);
    api.updateApplicationStatus.mockImplementation((_id: number, status: string) => Promise.resolve({ ...row, status }));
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
    expect(within(table).getByText("me@star.com")).toBeInTheDocument();
    expect(within(table).getByText("010-1234-5678")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "이력서 받기: 이력서.pdf" }));
    expect(client.downloadFile).toHaveBeenCalledWith("/api/admin/careers/applications/7/download", "이력서.pdf");

    // 이름을 누르면 남긴 말이 펼쳐진다
    await userEvent.click(screen.getByRole("button", { name: "홍지원 지원서 펼치기" }));
    expect(screen.getByText("잘 부탁드립니다")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("combobox", { name: "홍지원 상태" }));
    await userEvent.click(screen.getByRole("option", { name: "검토 중" }));
    expect(api.updateApplicationStatus).toHaveBeenCalledWith(7, "REVIEWING");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "홍지원 상태" })).toHaveTextContent("검토 중"));
  });

  it("상태 필터를 고르면 그 상태만 다시 읽는다", async () => {
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("combobox", { name: "상태별 보기" }));
    await userEvent.click(screen.getByRole("option", { name: "합격" }));
    await waitFor(() => expect(api.fetchApplications).toHaveBeenLastCalledWith("ACCEPTED"));
  });
});
