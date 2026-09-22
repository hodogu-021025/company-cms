import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser, InquirySummary } from "../api/types";
import { OPENING_REPLY, canonicalize, findReply, matchTopic, setCustomRules, type ChatContext, type Topic } from "./aiChatKnowledge";

vi.mock("../api/client", () => ({ apiJson: vi.fn() }));
import { apiJson } from "../api/client";

const anonymous: ChatContext = { user: null, previousTopic: null };

const member: CurrentUser = {
  userId: 7,
  username: "hong",
  fullName: "홍길동",
  email: "hong@example.com",
  phoneNumber: null,
  roles: ["ROLE_MEMBER"],
  plan: "PRO",
  billingCycle: "YEARLY",
  subscribed: true,
};

describe("canonicalize", () => {
  it("소문자·공백 제거 후 동의어를 대표어로 바꾼다", () => {
    expect(canonicalize("PRO 플랜 가격이 얼마야?")).toBe("pro요금제요금이얼마야?");
    expect(canonicalize("회원가입은 어떻게")).toBe("가입은어떻게");
  });
});

describe("matchTopic", () => {
  const cases: [string, Topic][] = [
    ["어떤 기능이 있어요?", "features"],
    ["자연어 질의응답이 뭐예요?", "nlq"],
    ["리포트는 어떻게 만들어져요?", "reports"],
    ["요금제별 질의 횟수는?", "limits"],
    ["요금제별 리포트 주기는?", "limits"],
    ["연간 결제 할인 있어요?", "yearly"],
    ["요금제 알려줘", "pricing"],
    ["플랜 가격은?", "pricing"],
    ["무료로 써볼 수 있나요?", "free"],
    ["업무시간을 어떻게 줄여?", "timeSaving"],
    ["시간 절약이 되나요?", "timeSaving"],
    ["생산성이 올라가요?", "timeSaving"],
    ["가입은 어떻게 해요?", "signup"],
    ["로그인이 안 돼요", "login"],
    ["문의는 어떻게 해요?", "inquiry"],
    ["답변은 얼마나 걸려요?", "sla"],
    ["첨부파일은 뭐가 되나요?", "attachments"],
    ["회사 소개해줘", "company"],
    ["기술 스택이 뭐야?", "tech"],
    ["사무실 어디에요?", "location"],
    ["슬랙 연동 되나요?", "api"],
    ["환불 가능해요?", "cancel"],
    ["몇 명까지 같이 쓸 수 있어요?", "team"],
    ["내 요금제 뭐야?", "myPlan"],
    ["지금 무슨 플랜 쓰고 있어?", "myPlan"],
    ["내 문의 답변 왔어?", "myInquiries"],
    ["안녕", "greeting"],
    ["고마워", "thanks"],
    ["지금 뭐해?", "idle"],
    ["뭐함", "idle"],
    // 챗봇 관리에 쌓였던 미답변 질문
    ["니 뭔데", "identity"],
    ["너 누구야?", "identity"],
    ["너는 뭐 할 수 있어?", "features"],
    ["오늘 몇일이야", "today"],
    ["오늘 며칠이야?", "today"],
    ["오늘 무슨 요일이야?", "today"],
    ["오늘 날씨 어때?", "weather"],
    ["미세먼지 심해?", "weather"],
    // 날짜 규칙이 생겨도 답변 소요 기간 질문은 그대로 (몇일 → 며칠 로 통일)
    ["답변 며칠 걸려요?", "sla"],
    ["답변 몇일 걸려요?", "sla"],
  ];
  it.each(cases)("%s → %s", (question, topic) => {
    expect(matchTopic(question, anonymous)).toBe(topic);
  });

  it("모르는 질문은 null", () => {
    expect(matchTopic("원심분리기가 뭐야?", anonymous)).toBeNull();
  });

  it("실제로 쌓였던 미응답 질문들에 준비된 주제가 있다", () => {
    const cases: [string, Topic][] = [
      ["너가 답할 수 있는 질문이 도대체 뭐야?", "help"],
      ["저녁 메뉴 추천해줘", "offTopic"],
      ["원심분리기 영어로 번역해줘", "offTopic"],
      ["왜 만족도 2%로는 부족해?", "stats"],
      ["너 바보야?", "banter"],
      ["너 과학은 못하는구나", "banter"],
      ["돈줘", "banter"],
      ["나가라는데", "banter"],
      ["너는 누가 만들어준거야?", "identity"],
      ["니 뭔데", "identity"],
      ["오늘 몇일이야", "today"],
      ["오늘 날씨 어때?", "weather"],
    ];
    for (const [question, topic] of cases) expect(matchTopic(question, anonymous), question).toBe(topic);
    // 사이트 관련 질문은 새 규칙에 빼앗기지 않는다
    expect(matchTopic("요금제 추천해줘", anonymous)).toBe("pricing");
    expect(matchTopic("이 사이트는 뭘로 만든 거야?", anonymous)).toBe("tech");
  });

  it("직전 주제가 있으면 이어지는 질문을 그 주제 안에서 찾는다", () => {
    expect(matchTopic("횟수는?", { user: null, previousTopic: "pricing" })).toBe("limits");
    expect(matchTopic("더 자세히 알려줘", { user: null, previousTopic: "reports" })).toBe("reports");
    expect(matchTopic("더 자세히 알려줘", anonymous)).toBeNull();
  });

  it("규칙에 실린 후속 질문 칩은 전부 어떤 규칙에든 걸린다", async () => {
    vi.mocked(apiJson).mockResolvedValue([]);
    const seen = new Set<string>();
    const queue = [...(OPENING_REPLY.suggestions ?? [])];
    while (queue.length > 0) {
      const question = queue.shift()!;
      if (seen.has(question)) continue;
      seen.add(question);
      const topic = matchTopic(question, anonymous);
      expect(topic, question).not.toBeNull();
      const reply = await findReply(question, { user: member, previousTopic: null });
      queue.push(...(reply.suggestions ?? []));
    }
    expect(seen.size).toBeGreaterThan(10);
  });
});

describe("findReply", () => {
  beforeEach(() => vi.mocked(apiJson).mockReset());

  it("모르는 질문은 unanswered 로 표시한다", async () => {
    const reply = await findReply("원심분리기가 뭐야?", anonymous);
    expect(reply.unanswered).toBe(true);
    expect(reply.topic).toBeUndefined();
  });

  it("오늘 날짜는 한국 시간 기준 YYYY-MM-DD 와 요일로 답한다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      // UTC 로는 13일 16시지만 한국은 14일 새벽 1시다
      vi.setSystemTime(new Date("2026-09-13T16:00:00Z"));
      const reply = await findReply("오늘 몇일이야", anonymous);
      expect(reply.text).toBe("오늘은 2026-09-14 월요일이에요.");
      expect(reply.unanswered).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("챗봇 정체와 날씨 질문에도 준비된 답을 준다 (미답변으로 쌓이지 않는다)", async () => {
    const identity = await findReply("니 뭔데", anonymous);
    expect(identity.text).toContain("STAR ChatBot");
    expect(identity.text).toContain("로그인하시면");
    expect(identity.unanswered).toBeUndefined();
    expect((await findReply("니 뭔데", { user: member, previousTopic: null })).text).toContain("로그인 중이시라");

    const weather = await findReply("오늘 날씨 어때?", anonymous);
    expect(weather.text).toContain("실시간 날씨는 확인할 수 없어요");
    expect(weather.unanswered).toBeUndefined();
  });

  it("비로그인 사용자가 내 요금제를 물으면 로그인을 안내한다", async () => {
    const reply = await findReply("내 요금제 뭐야?", anonymous);
    expect(reply.text).toContain("로그인");
    expect(reply.links?.map((l) => l.to)).toContain("/login");
  });

  it("로그인 사용자에게는 실제 요금제와 한도를 답한다", async () => {
    const reply = await findReply("내 요금제 뭐야?", { user: member, previousTopic: null });
    expect(reply.text).toContain("홍길동님은 현재 PRO 플랜 (연간 결제)");
    expect(reply.text).toContain("질의 무제한");
    expect(reply.topic).toBe("myPlan");
  });

  it("내 문의 현황은 서버에서 읽어 답한다", async () => {
    const list: InquirySummary[] = [
      { id: 1, inquirerName: "홍길동", subject: "첫 문의", status: "COMPLETED", assignedUserId: null, assignedUserName: null, createdAt: "2026-09-01T10:00:00" },
      { id: 2, inquirerName: "홍길동", subject: "두 번째 문의", status: "PENDING", assignedUserId: null, assignedUserName: null, createdAt: "2026-09-05T10:00:00" },
    ];
    vi.mocked(apiJson).mockResolvedValueOnce(list);
    const reply = await findReply("내 문의 답변 왔어?", { user: member, previousTopic: null });
    expect(apiJson).toHaveBeenCalledWith("/inquiries/mine");
    expect(reply.text).toContain("총 2건");
    expect(reply.text).toContain("답변 완료 1건 · 대기 중 1건");
    expect(reply.text).toContain('"두 번째 문의"는 대기중');
    expect(reply.links?.map((l) => l.to)).toContain("/inquiries/2");
  });

  it("관리자가 등록한 규칙은 코드 규칙보다 먼저 걸리고, 비활성 규칙은 무시한다", async () => {
    setCustomRules([
      { id: 5, keywords: ["세금계산서", "계산서"], answer: "마이페이지에서 발행돼요.", linkLabel: "마이페이지", linkTo: "/mypage", active: true, updatedAt: "" },
      { id: 6, keywords: ["환불"], answer: "관리자 환불 안내", linkLabel: null, linkTo: null, active: true, updatedAt: "" },
      { id: 7, keywords: ["배송"], answer: "비활성 답변", linkLabel: null, linkTo: null, active: false, updatedAt: "" },
    ]);
    try {
      expect(matchTopic("세금계산서 발행 되나요?", anonymous)).toBe("faq-5");
      const reply = await findReply("계산서 주세요", anonymous);
      expect(reply.text).toBe("마이페이지에서 발행돼요.");
      expect(reply.links).toEqual([{ label: "마이페이지", to: "/mypage" }]);
      expect(reply.topic).toBe("faq-5");
      // 코드의 cancel 규칙에도 "환불"이 있지만 관리자 규칙이 이긴다
      expect(matchTopic("환불 돼요?", anonymous)).toBe("faq-6");
      expect(matchTopic("배송 되나요?", anonymous)).toBeNull();
    } finally {
      setCustomRules([]);
    }
    expect(matchTopic("환불 돼요?", anonymous)).toBe("cancel");
  });

  it("문의 조회에 실패하면 My 문의 페이지로 안내한다", async () => {
    vi.mocked(apiJson).mockRejectedValueOnce(new Error("network"));
    const reply = await findReply("답변 왔어요?", { user: member, previousTopic: null });
    expect(reply.text).toContain("불러오지 못했어요");
  });
});
