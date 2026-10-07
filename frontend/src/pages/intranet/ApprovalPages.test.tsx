import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApprovalDetail, ApprovalSummary } from "../../api/approvals";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => <div role="status" aria-label="불러오는 중" /> }));
const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] } as { userId: number; username: string; roles: string[] } }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));
const api = vi.hoisted(() => ({
  fetchApprovalBox: vi.fn(),
  fetchPendingApprovalCount: vi.fn(),
  fetchApproval: vi.fn(),
  createApproval: vi.fn(),
  updateApproval: vi.fn(),
  submitApproval: vi.fn(),
  approveApproval: vi.fn(),
  rejectApproval: vi.fn(),
  withdrawApproval: vi.fn(),
  copyApproval: vi.fn(),
  deleteApproval: vi.fn(),
  uploadApprovalAttachment: vi.fn(),
  deleteApprovalAttachment: vi.fn(),
  fetchCcCandidates: vi.fn(),
}));
vi.mock("../../api/approvals", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../api/approvals")>()), ...api }));
const departments = vi.hoisted(() => ({ fetchOrganization: vi.fn() }));
vi.mock("../../api/departments", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../api/departments")>()), ...departments }));

import { ApprovalBoxPage } from "./ApprovalBoxPage";
import { ApprovalDetailPage } from "./ApprovalDetailPage";
import { ApprovalWritePage } from "./ApprovalWritePage";

function summary(overrides: Partial<ApprovalSummary> = {}): ApprovalSummary {
  return {
    id: 5,
    docNo: "2026-0007",
    form: "EXPENSE",
    title: "택시비 정산",
    drafterName: "김직원",
    drafterDepartment: "개발팀",
    status: "IN_PROGRESS",
    waitingFor: "팀장 · 개발팀",
    amount: 23000,
    submittedAt: "2026-10-06T10:00:00",
    completedAt: null,
    updatedAt: "2026-10-06T10:00:00",
    ...overrides,
  };
}

function detail(overrides: Partial<ApprovalDetail> = {}): ApprovalDetail {
  return {
    id: 5,
    docNo: "2026-0007",
    form: "GENERAL",
    title: "출장 기안",
    content: "부산 출장을 다녀오겠습니다.",
    amount: null,
    expenseDate: null,
    payee: null,
    drafterId: 2,
    drafterName: "김직원",
    drafterDepartment: "개발팀",
    status: "IN_PROGRESS",
    currentStep: 1,
    submittedAt: "2026-10-06T10:00:00",
    completedAt: null,
    createdAt: "2026-10-06T09:50:00",
    steps: [
      { order: 1, role: "TEAM_LEAD", department: "개발팀", decision: null, deciderName: null, decidedAt: null, comment: null, current: true },
      { order: 2, role: "ADMIN", department: null, decision: null, deciderName: null, decidedAt: null, comment: null, current: false },
    ],
    ccs: [{ userId: 9, name: "박참조" }],
    history: [{ action: "SUBMIT", actorName: "김직원", comment: null, createdAt: "2026-10-06T10:00:00" }],
    attachments: [],
    permissions: { edit: false, delete: false, submit: false, withdraw: false, decide: true, copy: false },
    ...overrides,
  };
}

function page<T>(content: T[]) {
  return { content, page: 0, size: 10, totalElements: content.length, totalPages: content.length ? 1 : 0 };
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
  // 참조자 후보: 부서 있는 직원과 부서 없는 관리자
  api.fetchCcCandidates.mockResolvedValue([
    { id: 9, name: "박참조", department: "운영팀" },
    { id: 7, name: "최관리", department: null },
  ]);
  departments.fetchOrganization.mockResolvedValue({
    departments: [{ id: 1, name: "운영팀", members: [{ id: 9, fullName: "박참조", email: "", phoneNumber: null, manager: false, admin: false, online: false, lastSeenAt: null, inactive: false }] }],
    unassigned: [],
  });
});

describe("ApprovalBoxPage", () => {
  it("팀장은 결재 대기부터 보고 대기 수가 탭에 붙으며, 탭을 바꾸면 그 결재함을 읽는다", async () => {
    auth.user = { userId: 1, username: "lead", roles: ["ROLE_EMPLOYEE", "ROLE_MANAGER"] };
    api.fetchApprovalBox.mockResolvedValueOnce(page([summary()])).mockResolvedValueOnce(page([]));
    api.fetchPendingApprovalCount.mockResolvedValue(1);
    render(
      <MemoryRouter initialEntries={["/intranet/approval"]}>
        <ApprovalBoxPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("택시비 정산")).toBeInTheDocument();
    expect(api.fetchApprovalBox).toHaveBeenCalledWith("PENDING", 0);
    expect(screen.getByText("지출결의서")).toBeInTheDocument();
    expect(screen.getByText(/팀장 · 개발팀 결재 차례/)).toBeInTheDocument();
    expect(screen.getByText(/23,000원/)).toBeInTheDocument();
    expect(await screen.findByLabelText("결재 대기 1건")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /택시비 정산/ })).toHaveAttribute("href", "/intranet/approval/5");

    await userEvent.click(screen.getByRole("tab", { name: "기안함" }));
    await waitFor(() => expect(api.fetchApprovalBox).toHaveBeenLastCalledWith("DRAFTED", 0));
    expect(await screen.findByText("기안한 문서가 없습니다.")).toBeInTheDocument();
  });

  it("결재하지 않는 직원에게는 결재 대기 탭이 없고 기안함부터 보인다", async () => {
    api.fetchApprovalBox.mockResolvedValue(page([summary({ status: "DRAFT", docNo: null, waitingFor: null, submittedAt: null })]));
    render(
      <MemoryRouter initialEntries={["/intranet/approval"]}>
        <ApprovalBoxPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("임시저장")).toBeInTheDocument();
    expect(api.fetchApprovalBox).toHaveBeenCalledWith("DRAFTED", 0);
    expect(screen.queryByRole("tab", { name: /결재 대기/ })).toBeNull();
    expect(api.fetchPendingApprovalCount).not.toHaveBeenCalled();
  });
});

describe("ApprovalWritePage", () => {
  function renderNew(url = "/intranet/approval/new") {
    return render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/intranet/approval/new" element={<ApprovalWritePage />} />
          <Route path="/intranet/approval/:id" element={<div>상세 화면</div>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("지출결의서는 금액·지출일·거래처를 채워야 저장되고, 참조자를 붙여 상신하면 상세로 간다", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    api.createApproval.mockResolvedValue(detail({ id: 31, status: "DRAFT" }));
    api.submitApproval.mockResolvedValue(detail({ id: 31 }));
    renderNew();
    await userEvent.click(screen.getByRole("radio", { name: /지출결의서/ }));
    await userEvent.type(screen.getByLabelText("제목 *"), "문구 구입");
    await userEvent.type(screen.getByLabelText("내용 *"), "사무용품");
    await userEvent.click(screen.getByRole("button", { name: "상신" }));
    expect(screen.getByRole("alert")).toHaveTextContent("지출 금액을 입력해주세요.");
    expect(api.createApproval).not.toHaveBeenCalled();

    // 금액은 쉼표를 넣어 보여 주고 숫자로 보낸다
    await userEvent.type(screen.getByLabelText("지출 금액 (원) *"), "35000");
    expect(screen.getByLabelText("지출 금액 (원) *")).toHaveValue("35,000");
    await userEvent.type(screen.getByLabelText("지출일"), "2026-10-01");
    await userEvent.type(screen.getByLabelText("거래처·사용처 *"), "문구점");
    // 공용 드롭다운에서 고른다 (브라우저 기본 select 가 아니다)
    expect(document.querySelector("select")).toBeNull();
    await userEvent.click(await screen.findByRole("combobox", { name: "참조자 고르기" }));
    await userEvent.click(within(screen.getByRole("listbox", { name: "참조자 고르기" })).getByRole("option", { name: "박참조 · 운영팀" }));
    expect(within(screen.getByRole("list", { name: "참조자" })).getByText("박참조")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "상신" }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(api.createApproval).toHaveBeenCalledWith({
      form: "EXPENSE",
      title: "문구 구입",
      content: "사무용품",
      amount: 35000,
      expenseDate: "2026-10-01",
      payee: "문구점",
      ccUserIds: [9],
    });
    await waitFor(() => expect(api.submitApproval).toHaveBeenCalledWith(31));
    expect(await screen.findByText("상세 화면")).toBeInTheDocument();
    confirmSpy.mockRestore();
    // 입력이 많아(제목·내용·금액·날짜·거래처·참조자) 테스트를 함께 돌리면 기본 5초를 넘길 때가 있다
  }, 15_000);

  it("임시저장은 상신하지 않고 저장만 하며, 기안서는 금액을 보내지 않는다", async () => {
    api.createApproval.mockResolvedValue(detail({ id: 32, status: "DRAFT" }));
    renderNew();
    await userEvent.type(screen.getByLabelText("제목 *"), "출장 기안");
    await userEvent.type(screen.getByLabelText("내용 *"), "부산 출장");
    expect(screen.queryByLabelText("지출 금액 (원) *")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "임시저장" }));
    await waitFor(() => expect(api.createApproval).toHaveBeenCalledWith(expect.objectContaining({ form: "GENERAL", amount: null, payee: null })));
    expect(api.submitApproval).not.toHaveBeenCalled();
    expect(await screen.findByText("상세 화면")).toBeInTheDocument();
  });
});

describe("ApprovalDetailPage", () => {
  function renderDetail() {
    return render(
      <MemoryRouter initialEntries={["/intranet/approval/5"]}>
        <Routes>
          <Route path="/intranet/approval/:id" element={<ApprovalDetailPage />} />
          <Route path="/intranet/approval/:id/edit" element={<div>수정 화면</div>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("결재선 칸에 차례를 보여 주고, 반려는 사유를 넣어야 확정된다", async () => {
    api.fetchApproval.mockResolvedValue(detail());
    api.rejectApproval.mockResolvedValue(
      detail({
        status: "REJECTED",
        currentStep: null,
        steps: [
          { order: 1, role: "TEAM_LEAD", department: "개발팀", decision: "REJECTED", deciderName: "이팀장", decidedAt: "2026-10-06T11:00:00", comment: "일정 조정", current: false },
          { order: 2, role: "ADMIN", department: null, decision: null, deciderName: null, decidedAt: null, comment: null, current: false },
        ],
        permissions: { edit: false, delete: false, submit: false, withdraw: false, decide: false, copy: false },
      }),
    );
    renderDetail();
    const line = await screen.findByRole("list", { name: "결재선" });
    expect(within(line).getByLabelText("1단계 팀장")).toHaveTextContent("결재 차례");
    expect(within(line).getByLabelText("2단계 관리자")).toHaveTextContent("대기");
    expect(screen.getByText("참조: 박참조")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "반려" }));
    const confirm = screen.getByRole("button", { name: "반려 확정" });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText("반려 사유"), "일정 조정");
    await userEvent.click(confirm);
    expect(api.rejectApproval).toHaveBeenCalledWith(5, "일정 조정");
    await waitFor(() => expect(within(screen.getByRole("list", { name: "결재선" })).getByLabelText("1단계 팀장")).toHaveTextContent("이팀장반려"));
    expect(screen.getByLabelText("1단계 팀장")).toHaveTextContent("일정 조정");
    expect(screen.queryByRole("button", { name: "승인" })).toBeNull();
  });

  it("승인은 의견 없이도 되고, 기안자는 반려된 문서를 다시 기안하면 수정 화면으로 간다", async () => {
    api.fetchApproval.mockResolvedValueOnce(detail());
    api.approveApproval.mockResolvedValue(detail({ currentStep: 2, permissions: { edit: false, delete: false, submit: false, withdraw: false, decide: false, copy: false } }));
    const view = renderDetail();
    await userEvent.click(await screen.findByRole("button", { name: "승인" }));
    await userEvent.click(screen.getByRole("button", { name: "승인 확정" }));
    expect(api.approveApproval).toHaveBeenCalledWith(5, null);
    await waitFor(() => expect(screen.queryByRole("button", { name: "승인" })).toBeNull());
    view.unmount();

    api.fetchApproval.mockResolvedValueOnce(detail({ status: "REJECTED", permissions: { edit: false, delete: false, submit: false, withdraw: false, decide: false, copy: true } }));
    api.copyApproval.mockResolvedValue(detail({ id: 40, status: "DRAFT" }));
    renderDetail();
    await userEvent.click(await screen.findByRole("button", { name: "이 내용으로 다시 기안" }));
    expect(api.copyApproval).toHaveBeenCalledWith(5);
    expect(await screen.findByText("수정 화면")).toBeInTheDocument();
  });
});

describe("결재 점검에서 고친 것", () => {
  it("새 문서의 첨부가 실패하면 같은 문서를 또 만들지 않고, 그 문서의 수정 화면으로 옮겨 알린다", async () => {
    api.createApproval.mockResolvedValue(detail({ id: 41, status: "DRAFT" }));
    api.uploadApprovalAttachment.mockRejectedValueOnce(new Error("upload failed"));
    api.fetchApproval.mockResolvedValue(detail({ id: 41, status: "DRAFT", permissions: { ...detail().permissions, edit: true } }));
    render(
      <MemoryRouter initialEntries={["/intranet/approval/new"]}>
        <Routes>
          <Route path="/intranet/approval/new" element={<ApprovalWritePage />} />
          <Route path="/intranet/approval/:id/edit" element={<ApprovalWritePage />} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.type(screen.getByLabelText("제목 *"), "첨부 실패");
    await userEvent.type(screen.getByLabelText("내용 *"), "본문");
    const file = new File(["%PDF"], "견적서.pdf", { type: "application/pdf" });
    await userEvent.upload(screen.getByLabelText("첨부파일 고르기"), file);
    await userEvent.click(screen.getByRole("button", { name: "임시저장" }));

    expect(await screen.findByText(/문서는 저장했지만 첨부 1개\(견적서.pdf\)를 올리지 못했습니다/)).toBeInTheDocument();
    expect(api.createApproval).toHaveBeenCalledTimes(1);
  });

  it("올릴 수 없는 파일(형식·20MB 초과)은 고를 때 걸러 알린다", async () => {
    render(
      <MemoryRouter initialEntries={["/intranet/approval/new"]}>
        <Routes>
          <Route path="/intranet/approval/new" element={<ApprovalWritePage />} />
        </Routes>
      </MemoryRouter>,
    );
    const exe = new File(["x"], "setup.exe", { type: "application/octet-stream" });
    const big = new File(["x"], "큰파일.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: 21 * 1024 * 1024 });
    await userEvent.upload(screen.getByLabelText("첨부파일 고르기"), [exe, big], { applyAccept: false });
    expect(screen.getByRole("alert")).toHaveTextContent("setup.exe (올릴 수 없는 형식)");
    expect(screen.getByRole("alert")).toHaveTextContent("큰파일.pdf (20MB 초과)");
    expect(screen.queryByText("setup.exe", { selector: "li *" })).toBeNull();
  });

  it("참조자 후보에 부서 없는 직원도 나온다", async () => {
    render(
      <MemoryRouter initialEntries={["/intranet/approval/new"]}>
        <Routes>
          <Route path="/intranet/approval/new" element={<ApprovalWritePage />} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByRole("combobox", { name: "참조자 고르기" }));
    expect(within(screen.getByRole("listbox", { name: "참조자 고르기" })).getByRole("option", { name: "최관리 · 부서 없음" })).toBeInTheDocument();
  });

  it("결재함을 불러오지 못하면 다시 시도할 수 있다", async () => {
    api.fetchApprovalBox.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(page([summary()]));
    render(
      <MemoryRouter initialEntries={["/intranet/approval?box=DRAFTED"]}>
        <ApprovalBoxPage />
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("list", { name: "기안함" })).toBeInTheDocument();
  });
});
