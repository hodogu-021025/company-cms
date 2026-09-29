import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
// 공고를 읽는 동안 보이는 로고 로딩 (테마 없이 그린다)
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const auth = vi.hoisted(() => ({ user: null as null | { fullName: string; email: string; phoneNumber: string | null } }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false, login: vi.fn(), logout: vi.fn(), refreshUser: vi.fn() }) }));
const api = vi.hoisted(() => ({ submitApplication: vi.fn() }));
vi.mock("../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/careers")>();
  return { ...actual, submitApplication: api.submitApplication };
});

// 공고는 서버(API)에서 읽는다. 테스트는 옮기기 전 공고 7개로 흉내 낸다
vi.mock("../api/careerPostings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/careerPostings")>();
  const { fixturePostingsApi } = await import("../test/careerPostingsFixture");
  return { ...actual, ...fixturePostingsApi };
});

import { ApiError } from "../api/client";
import { CareerApplyPage } from "./CareerApplyPage";

function TestStub() {
  return <p>적성검사 화면 {useParams().id}</p>;
}

// 지원 페이지는 RequireAuth 안에 있어 로그인 사용자가 항상 있다. 이름·연락처·이메일은 계정 정보로 잠근다
function renderAt(path = "/careers/develop/backend-engineer/apply") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/careers/:group/:id/apply" element={<CareerApplyPage />} />
        <Route path="/careers/applications/:id/test" element={<TestStub />} />
      </Routes>
    </MemoryRouter>,
  );
}

// 공고를 서버에서 읽은 뒤에 폼이 그려지므로, 폼이 나올 때까지 기다린다
async function renderLoaded(path?: string) {
  const view = renderAt(path);
  await screen.findByRole("region", { name: "지원서 작성" });
  return view;
}

describe("CareerApplyPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { fullName: "홍지원", email: "me@star.com", phoneNumber: "010-1234-5678" };
    api.submitApplication.mockResolvedValue({ applicationId: 42 });
    // 제출은 30분 검사가 바로 시작된다는 확인창을 거친다
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  it("계정의 이름·연락처·이메일을 잠근 채 보여주고, 이력서를 붙여 올리면 곧장 적성검사로 넘어간다", async () => {
    await renderLoaded();
    const form = await screen.findByRole("region", { name: "지원서 작성" });
    expect(within(form).getByRole("heading", { name: "백엔드 개발자 (Spring Boot) 지원" })).toBeInTheDocument();
    // 요약 줄은 직군 카드와 같은 양식
    expect(within(form).getByText("플랫폼개발팀")).toBeInTheDocument();
    expect(within(form).getByText("2026.09.01 ~ 상시")).toBeInTheDocument();
    expect(screen.getByText(/필수 문항을 모두 맞혀야 지원서가 최종 제출됩니다/)).toBeInTheDocument();

    const name = screen.getByLabelText("이름");
    const phone = screen.getByLabelText("연락처");
    const email = screen.getByLabelText("이메일");
    expect(name).toHaveValue("홍지원");
    expect(phone).toHaveValue("010-1234-5678");
    expect(email).toHaveValue("me@star.com");
    expect(name).toHaveAttribute("readonly");
    expect(phone).toHaveAttribute("readonly");
    expect(email).toHaveAttribute("readonly");
    await userEvent.type(name, "x");
    expect(name).toHaveValue("홍지원");

    // 이력서 파일만 붙이면 제출할 수 있다
    const submit = screen.getByRole("button", { name: "제출하고 적성검사 시작" });
    expect(submit).toBeDisabled();
    const resume = new File(["pdf"], "이력서.pdf", { type: "application/pdf" });
    await userEvent.upload(screen.getByLabelText("이력서 파일"), resume);
    expect(screen.getByText(/이력서\.pdf/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/하고 싶은 말/), "잘 부탁드립니다");
    expect(submit).toBeEnabled();

    await userEvent.click(submit);
    // 지원자 정보는 보내지 않는다 (서버가 계정에서 채운다)
    expect(api.submitApplication).toHaveBeenCalledWith({ postingGroup: "develop", postingId: "backend-engineer", postingTitle: "백엔드 개발자 (Spring Boot)", message: "잘 부탁드립니다" }, resume);
    // 이력서만 저장된 상태라 완료 화면 없이 곧장 그 지원서의 적성검사로 넘어간다
    expect(await screen.findByText("적성검사 화면 42")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "지원서 작성" })).toBeNull();
  });

  it("계정에 연락처가 없으면 마이페이지 안내를 보여주고 제출할 수 없다", async () => {
    auth.user = { fullName: "홍지원", email: "me@star.com", phoneNumber: null };
    await renderLoaded();
    expect(await screen.findByLabelText("연락처")).toHaveValue("");
    expect(screen.getByRole("link", { name: "마이페이지에서 연락처 등록" })).toHaveAttribute("href", "/mypage");
    await userEvent.upload(screen.getByLabelText("이력서 파일"), new File(["pdf"], "resume.pdf", { type: "application/pdf" }));
    expect(screen.getByRole("button", { name: "제출하고 적성검사 시작" })).toBeDisabled();
  });

  it("공고로 돌아가는 링크가 있고, 없는 공고와 마감된 공고는 안내만 보여준다", async () => {
    await renderLoaded();
    expect(await screen.findByRole("link", { name: "‹ 공고로 돌아가기" })).toHaveAttribute("href", "/careers/develop/backend-engineer");
    renderAt("/careers/develop/nope/apply");
    expect(await screen.findByText("없는 공고입니다.")).toBeInTheDocument();
    // 마감된 공고: 오늘을 마감일 다음날로 둔다 (날짜만 바꿔야 공고를 기다릴 수 있다)
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-01T09:00:00") });
    try {
      renderAt("/careers/develop/frontend-engineer/apply");
      expect(await screen.findByText("접수가 마감된 공고입니다.")).toBeInTheDocument();
      expect(screen.getAllByRole("region", { name: "지원서 작성" })).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("이력서 형식이 아닌 파일은 받지 않고 안내하며, 서버가 거절하면 그 문구를 보여준다", async () => {
    api.submitApplication.mockRejectedValue(new ApiError("지원서 접수가 너무 잦습니다. 한 시간 뒤에 다시 시도해주세요.", 429));
    await renderLoaded();
    // 브라우저의 accept 는 안내일 뿐이라(다른 파일도 고를 수 있다) 화면 쪽 검사가 막아야 한다. user-event 는 accept 로 거르므로 끈다
    await userEvent.upload(screen.getByLabelText("이력서 파일"), new File(["x"], "photo.png", { type: "image/png" }), { applyAccept: false });
    expect(screen.getByText(/pdf, doc, docx, hwp, hwpx, pptx, zip 파일만 받습니다/)).toBeInTheDocument();
    expect(screen.queryByText(/photo\.png/)).toBeNull();

    await userEvent.upload(screen.getByLabelText("이력서 파일"), new File(["pdf"], "resume.pdf", { type: "application/pdf" }));
    await userEvent.click(screen.getByRole("button", { name: "제출하고 적성검사 시작" }));
    expect(await screen.findByText("지원서 접수가 너무 잦습니다. 한 시간 뒤에 다시 시도해주세요.")).toBeInTheDocument();
  });

  it("고른 뒤 입력값을 비워 같은 파일을 다시 고를 수 있고, 점선 상자에 끌어다 놓아도 붙는다", async () => {
    await renderLoaded();
    const input = screen.getByLabelText<HTMLInputElement>("이력서 파일");
    // 브라우저는 값이 같으면 change 를 다시 보내지 않으므로, 지운 뒤 같은 파일을 고르려면 값이 비어 있어야 한다
    await userEvent.upload(input, new File(["pdf"], "resume.pdf", { type: "application/pdf" }));
    expect(screen.getByText(/resume\.pdf/)).toBeInTheDocument();
    expect(input.value).toBe("");
    await userEvent.click(screen.getByRole("button", { name: "파일 제거" }));
    expect(screen.queryByText(/resume\.pdf/)).toBeNull();

    fireEvent.drop(screen.getByTestId("resume-dropzone"), { dataTransfer: { files: [new File(["hwp"], "이력서.hwp")] } });
    expect(screen.getByText(/이력서\.hwp/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "제출하고 적성검사 시작" })).toBeEnabled();
  });

  it("확인창에서 취소하면 제출하지 않는다 (검사 타이머가 바로 시작되므로)", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    await renderLoaded();
    await userEvent.upload(screen.getByLabelText("이력서 파일"), new File(["pdf"], "resume.pdf", { type: "application/pdf" }));
    await userEvent.click(screen.getByRole("button", { name: "제출하고 적성검사 시작" }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("30분"));
    expect(api.submitApplication).not.toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "지원서 작성" })).toBeInTheDocument();
  });
});
