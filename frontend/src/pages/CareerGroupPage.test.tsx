import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
// 공고를 읽는 동안 보이는 로고 로딩 (테마 없이 그린다)
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
// 공고는 서버(API)에서 읽는다. 테스트는 옮기기 전 공고 7개로 흉내 낸다
vi.mock("../api/careerPostings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/careerPostings")>();
  const { fixturePostingsApi } = await import("../test/careerPostingsFixture");
  return { ...actual, ...fixturePostingsApi };
});

import { employmentShort, experienceLevel, formatDeadline, formatPeriod, isPostingClosed } from "../data/careerPostings";
import { CAREER_POSTINGS_FIXTURE as CAREER_POSTINGS } from "../test/careerPostingsFixture";
import { CareerGroupPage } from "./CareerGroupPage";
import { CareerPostingPage } from "./CareerPostingPage";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/careers/:group" element={<CareerGroupPage />} />
        <Route path="/careers/:group/:id" element={<CareerPostingPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CareerGroupPage", () => {
  it("직군 이름·안내와 그 직군의 공고 카드를 보여주고, 카드는 상세로 이어진다", async () => {
    renderAt("/careers/develop");
    expect(screen.getByRole("heading", { name: "Develop" })).toBeInTheDocument();
    expect(screen.getByText(/개발 직군입니다/)).toBeInTheDocument();
    const list = await screen.findByRole("list", { name: "Develop 공고" });
    const cards = within(list).getAllByRole("link");
    expect(cards).toHaveLength(CAREER_POSTINGS.filter((p) => p.group === "develop").length);
    expect(cards[0]).toHaveAttribute("href", "/careers/develop/backend-engineer");
    expect(within(cards[0]).getByText("백엔드 개발자 (Spring Boot)")).toBeInTheDocument();
    // 아래 한 줄: 직군 ┃ 팀 ┃ 경력 ┃ 정규 ┃ 게시일 ~ 마감(상시)
    expect(within(cards[0]).getByText("Develop")).toBeInTheDocument();
    expect(within(cards[0]).getByText("플랫폼개발팀")).toBeInTheDocument();
    expect(within(cards[0]).getByText("경력")).toBeInTheDocument();
    expect(within(cards[0]).getByText("정규")).toBeInTheDocument();
    expect(within(cards[0]).getByText("2026.09.01 ~ 상시")).toBeInTheDocument();
    expect(within(cards[0]).queryByText("정규직")).toBeNull();
    expect(screen.queryByText(/공고가 없습니다/)).toBeNull();
    expect(screen.getByRole("link", { name: "‹ 채용공고" })).toHaveAttribute("href", "/careers");
    // 지원은 공고 상세 안에서 하므로 목록에는 지원 링크가 없다
    expect(screen.queryByRole("link", { name: /지원/ })).toBeNull();
  });

  it("세 직군 모두 공고가 하나 이상 있다", () => {
    for (const group of ["develop", "operate", "business"]) {
      expect(CAREER_POSTINGS.filter((p) => p.group === group).length).toBeGreaterThan(0);
    }
    // 같은 직군 안에서 id 가 겹치지 않는다
    const keys = CAREER_POSTINGS.map((p) => `${p.group}/${p.id}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("없는 직군이면 안내만 보여준다", () => {
    renderAt("/careers/nope");
    expect(screen.getByText("없는 직군입니다.")).toBeInTheDocument();
  });
});

describe("CareerPostingPage", () => {
  it("공고 제목·조건·업무·요건·우대를 보여주고 지원 안내로 이어진다", async () => {
    renderAt("/careers/develop/backend-engineer");
    expect(await screen.findByRole("heading", { name: "백엔드 개발자 (Spring Boot)" })).toBeInTheDocument();
    expect(screen.getByText("플랫폼개발팀")).toBeInTheDocument();
    // 경력 줄에 고용 형태를 함께 "정규직 | 경력 3년 이상" 꼴로
    expect(screen.getByText("정규직 | 경력 3년 이상")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "주요 업무" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "자격 요건" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "우대 사항" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "전형 안내" })).toBeInTheDocument();
    // 전형 절차는 그림이 아니라 글로: 다섯 단계가 순서대로
    const steps = within(screen.getByRole("list", { name: "전형 절차" })).getAllByRole("listitem").map((li) => li.textContent);
    expect(steps).toEqual(["step 1서류 접수→", "step 2적성 검사→", "step 3서류 검토→", "step 4비대면 면접→", "step 5대면 면접→", "step 6최종 합격"]);
    expect(screen.getByText(/Flyway 마이그레이션/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "‹ Develop 공고" })).toHaveAttribute("href", "/careers/develop");
    // 지원하기는 지원 페이지(로그인 필요)로 잇는다
    expect(screen.getByRole("link", { name: "지원하기" })).toHaveAttribute("href", "/careers/develop/backend-engineer/apply");
    // 지원 안내 상자에 공고 이름이 다시 나온다
    const aside = screen.getByRole("complementary", { name: "지원 안내" });
    expect(within(aside).getByText("백엔드 개발자 (Spring Boot) 포지션에 지원하기")).toBeInTheDocument();
    // 접수 기간은 위의 정보 표에만 있고 지원 상자에는 없다
    expect(within(aside).queryByText(/접수 기간/)).toBeNull();
  });

  it("마감된 공고는 지원 버튼 대신 마감 안내와 다른 공고 링크를 보여준다", async () => {
    // 2026-10-31 마감인 프론트엔드 공고를 2027년에 연다
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 0, 1));
    try {
      renderAt("/careers/develop/frontend-engineer");
      expect(await screen.findByText("접수가 마감된 공고입니다")).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "지원하기" })).toBeNull();
      expect(screen.getByRole("link", { name: "다른 공고 보기" })).toHaveAttribute("href", "/careers/develop");
    } finally {
      vi.useRealTimers();
    }
  });

  it("없는 공고면 안내만 보여준다", async () => {
    renderAt("/careers/develop/nope");
    expect(await screen.findByText("없는 공고입니다.")).toBeInTheDocument();
  });
});

describe("마감 판정", () => {
  const base = CAREER_POSTINGS[0];
  it("마감일이 지나면 마감, 당일까지는 진행 중, 상시 채용은 마감되지 않는다", () => {
    const today = new Date(2026, 9, 10); // 2026-10-10
    expect(isPostingClosed({ ...base, deadline: "2026-10-09" }, today)).toBe(true);
    expect(isPostingClosed({ ...base, deadline: "2026-10-10" }, today)).toBe(false);
    expect(isPostingClosed({ ...base, deadline: null }, today)).toBe(false);
    expect(formatDeadline({ ...base, deadline: "2026-10-31" })).toBe("2026.10.31 마감");
    expect(formatDeadline({ ...base, deadline: null })).toBe("상시 채용");
  });

  it("목록 한 줄 표기: 신입/경력, 고용 형태 줄임, 접수 기간", () => {
    expect(experienceLevel({ ...base, experience: "경력 3년 이상" })).toBe("경력");
    expect(experienceLevel({ ...base, experience: "신입 (6개월, 정규직 전환 검토)" })).toBe("신입");
    expect(experienceLevel({ ...base, experience: "신입·경력" })).toBe("신입·경력");
    expect(employmentShort({ ...base, employmentType: "정규직" })).toBe("정규");
    expect(employmentShort({ ...base, employmentType: "계약직" })).toBe("계약");
    expect(employmentShort({ ...base, employmentType: "인턴" })).toBe("인턴");
    expect(formatPeriod({ ...base, postedOn: "2026-09-03", deadline: "2026-09-27" })).toBe("2026.09.03 ~ 2026.09.27");
    expect(formatPeriod({ ...base, postedOn: "2026-09-03", deadline: null })).toBe("2026.09.03 ~ 상시");
  });
});
