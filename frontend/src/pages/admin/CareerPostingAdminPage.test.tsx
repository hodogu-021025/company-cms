import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
// 달력의 공휴일 표시는 이 테스트와 관계없어 서버를 부르지 않게 한다
vi.mock("../../api/holidays", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/holidays")>();
  return { ...actual, useHolidays: () => undefined };
});
const careers = vi.hoisted(() => ({ fetchCareerScope: vi.fn() }));
vi.mock("../../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/careers")>();
  return { ...actual, ...careers };
});
const api = vi.hoisted(() => ({ fetchAdminPostings: vi.fn(), createPosting: vi.fn(), updatePosting: vi.fn(), deletePosting: vi.fn() }));
vi.mock("../../api/careerPostings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/careerPostings")>();
  return { ...actual, ...api };
});

import { CAREER_POSTINGS_FIXTURE } from "../../test/careerPostingsFixture";
import { CareerPostingAdminPage } from "./CareerPostingAdminPage";

// 폼 입력이 많아 전체 테스트를 한꺼번에 돌릴 때 기본 5초를 넘길 수 있다
vi.setConfig({ testTimeout: 20000 });

const develop = CAREER_POSTINGS_FIXTURE.filter((p) => p.group === "develop");

function page(content = develop) {
  return { content, page: 0, size: 10, totalElements: content.length, totalPages: 1 };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <CareerPostingAdminPage />
    </MemoryRouter>,
  );
}

describe("CareerPostingAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    careers.fetchCareerScope.mockResolvedValue({ all: false, groups: ["develop"] });
    api.fetchAdminPostings.mockResolvedValue(page());
    api.createPosting.mockImplementation((input) => Promise.resolve({ ...input }));
    api.updatePosting.mockImplementation((_g, _id, input) => Promise.resolve({ ...input }));
    api.deletePosting.mockResolvedValue(undefined);
  });

  it("문항이 없는 공고에는 지원을 받을 수 없다는 경고, 게시일 전 공고에는 게시 예정이 붙는다", async () => {
    const [first, second] = develop;
    api.fetchAdminPostings.mockResolvedValue(page([
      { ...first, questionCount: 0 },
      { ...second, postedOn: "2999-01-01", deadline: null, questionCount: 3 },
    ]));
    renderPage();
    const table = await screen.findByRole("table");
    expect(within(table).getAllByText("적성검사 문항이 없어 지원을 받을 수 없습니다")).toHaveLength(1);
    expect(within(table).getByText("게시 예정")).toBeInTheDocument();
  });

  it("팀장은 자기 직군 공고를 표로 보고, 공고는 채용 페이지로 이어진다", async () => {
    renderPage();
    const table = await screen.findByRole("table");
    expect(api.fetchAdminPostings).toHaveBeenCalledWith(null, 0);
    expect(within(table).getAllByRole("row")).toHaveLength(develop.length + 1);
    expect(within(table).getByRole("link", { name: "백엔드 개발자 (Spring Boot)" })).toHaveAttribute("href", "/careers/develop/backend-engineer");
    expect(within(table).getByText("/develop/backend-engineer")).toBeInTheDocument();
    expect(within(table).getByText("정규직 | 경력 3년 이상")).toBeInTheDocument();
    expect(within(table).getByText("2026.09.01 ~ 상시")).toBeInTheDocument();
    expect(await screen.findByText(/우리 팀 직군의 공고만 다룰 수 있습니다/)).toBeInTheDocument();
  });

  it("공고 추가: 제목을 적으면 주소가 자동으로 만들어지고, 조건·항목을 채우면 만든다. 다시 누르면 폼이 닫힌다", async () => {
    renderPage();
    await screen.findByRole("table");
    const toggle = screen.getByRole("button", { name: "공고 추가" });
    await userEvent.click(toggle);
    const form = screen.getByRole("form", { name: "공고 추가" });
    expect(within(form).getByRole("combobox", { name: "공고 직군" })).toHaveTextContent("Develop");
    const submit = within(form).getByRole("button", { name: "추가" });
    expect(submit).toBeDisabled();

    // 제목을 적는 대로 주소가 만들어진다
    await userEvent.type(within(form).getByLabelText("공고 제목"), "QA 엔지니어");
    expect(within(form).getByLabelText("공고 주소")).toHaveValue("qa-engineer");
    // 주소를 직접 고치면 영어 소문자·숫자·하이픈만 받고, 그 뒤로는 제목을 따라가지 않는다
    await userEvent.clear(within(form).getByLabelText("공고 주소"));
    await userEvent.type(within(form).getByLabelText("공고 주소"), "QA 엔지니어");
    expect(within(form).getByText(/영어 소문자·숫자·하이픈/)).toBeInTheDocument();
    await userEvent.clear(within(form).getByLabelText("공고 주소"));
    await userEvent.type(within(form).getByLabelText("공고 주소"), "qa-engineer");
    await userEvent.type(within(form).getByLabelText("공고 제목"), " (자동화)");
    expect(within(form).getByLabelText("공고 주소")).toHaveValue("qa-engineer");
    await userEvent.type(within(form).getByLabelText("소속 팀"), "품질팀");
    await userEvent.type(within(form).getByLabelText("경력 조건"), "경력 2년 이상");
    await userEvent.click(within(form).getByLabelText("상시 채용"));
    await userEvent.type(within(form).getByLabelText("주요 업무 1"), "테스트 자동화");
    await userEvent.click(within(form).getByRole("button", { name: "주요 업무 추가" }));
    await userEvent.type(within(form).getByLabelText("주요 업무 2"), "릴리스 검수");
    await userEvent.type(within(form).getByLabelText("자격 요건 1"), "테스트 경험 2년 이상");
    expect(submit).toBeEnabled();
    await userEvent.click(submit);

    await waitFor(() =>
      expect(api.createPosting).toHaveBeenCalledWith(
        expect.objectContaining({
          group: "develop",
          id: "qa-engineer",
          title: "QA 엔지니어 (자동화)",
          team: "품질팀",
          employmentType: "정규직",
          experience: "경력 2년 이상",
          location: "서울 강남",
          deadline: null,
          responsibilities: ["테스트 자동화", "릴리스 검수"],
          requirements: ["테스트 경험 2년 이상"],
          preferred: [],
        }),
      ),
    );
    // 저장되면 폼이 닫히고 목록을 다시 읽는다
    await waitFor(() => expect(screen.queryByRole("form", { name: "공고 추가" })).toBeNull());
    expect(api.fetchAdminPostings.mock.calls.length).toBeGreaterThanOrEqual(2);

    // 한 번 누르면 열리고, 다시 누르면 닫힌다
    await userEvent.click(toggle);
    expect(screen.getByRole("form", { name: "공고 추가" })).toBeInTheDocument();
    await userEvent.click(toggle);
    await waitFor(() => expect(screen.queryByRole("form", { name: "공고 추가" })).toBeNull());
  });

  // 지원서가 들어온 채용 기간은 게시일을 바꿀 수 없다 (바꾸면 떨어진 지원자가 다시 지원할 수 있었다)
  it("지원서가 들어온 공고는 수정 폼에서 게시일이 잠긴다", async () => {
    api.fetchAdminPostings.mockResolvedValue(page([{ ...develop[0], hasApplications: true }, ...develop.slice(1)]));
    renderPage();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "백엔드 개발자 (Spring Boot) 수정" }));
    const form = screen.getByRole("form", { name: "공고 수정" });
    expect(within(form).getByLabelText("게시일")).toHaveAttribute("readonly");
    expect(within(form).getByText(/지원서가 들어온 공고라 게시일을 바꿀 수 없습니다/)).toBeInTheDocument();
  });

  it("목록을 못 읽으면 다시 시도할 수 있다", async () => {
    api.fetchAdminPostings.mockRejectedValueOnce(new Error("network"));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("수정: 기존 내용이 채워지고 주소(직군·공고 주소)는 잠긴다. 삭제는 확인 뒤에 한다", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "백엔드 개발자 (Spring Boot) 수정" }));
    const form = screen.getByRole("form", { name: "공고 수정" });
    expect(within(form).getByLabelText("공고 주소")).toHaveValue("backend-engineer");
    expect(within(form).getByLabelText("공고 주소")).toBeDisabled();
    expect(within(form).getByRole("combobox", { name: "공고 직군" })).toBeDisabled();
    expect(within(form).getByLabelText("공고 제목")).toHaveValue("백엔드 개발자 (Spring Boot)");
    expect(within(form).getByLabelText("상시 채용")).toBeChecked();
    expect(within(form).getByLabelText("주요 업무 1")).toHaveValue(develop[0].responsibilities[0]);

    await userEvent.clear(within(form).getByLabelText("공고 제목"));
    await userEvent.type(within(form).getByLabelText("공고 제목"), "백엔드 개발자 (Kotlin)");
    await userEvent.click(within(form).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(api.updatePosting).toHaveBeenCalledWith("develop", "backend-engineer", expect.objectContaining({ title: "백엔드 개발자 (Kotlin)" })));

    // 지운 뒤 다시 읽으면 그 공고가 빠진다
    api.fetchAdminPostings.mockResolvedValue(page(develop.slice(1)));
    await userEvent.click(screen.getByRole("button", { name: "프론트엔드 개발자 (React) 삭제" }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("이미 받은 지원서는 채용 관리에 그대로 남습니다"));
    await waitFor(() => expect(api.deletePosting).toHaveBeenCalledWith("develop", "frontend-engineer"));
  });
});
