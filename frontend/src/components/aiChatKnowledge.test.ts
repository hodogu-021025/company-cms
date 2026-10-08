import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser, InquirySummary } from "../api/types";
import { OPENING_REPLY, canonicalize, findReply, matchTopic, setCustomRules, type ChatContext, type Topic } from "./aiChatKnowledge";

vi.mock("../api/client", () => ({ apiJson: vi.fn() }));
import { apiJson } from "../api/client";
import { COMPANY, COMPANY_FULL_ADDRESS } from "../data/company";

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

  it("낱말이 겹쳐 엉뚱한 답을 하던 질문들이 제 주제로 간다", () => {
    const fixed: [string, Topic][] = [
      ["채용 공고 어디서 봐요?", "careers"],
      ["개발자 채용하나요?", "careers"],
      ["지원한 결과는 어떻게 확인해요?", "careerStatus"],
      ["회원 탈퇴하고 싶어요", "cancel"],
      ["비회원도 문의 가능해요?", "inquiry"],
      ["회원정보 수정은 어디서 해요?", "account"],
      ["서비스 해지하려면?", "cancel"],
      ["구독 취소하고 싶어요", "cancel"],
      ["플랜 해지는 어떻게 해요?", "cancel"],
      ["문의 등록은 어떻게 해요?", "inquiry"],
      ["STAR 기능 뭐 있어?", "features"],
      ["API 문서는 어디서 봐요?", "api"],
      ["전화번호 알려줘", "contact"],
      ["사무실 어디에요?", "location"],
    ];
    for (const [question, topic] of fixed) expect(matchTopic(question, anonymous), question).toBe(topic);
    // 요금과 관계없는 "프로필", "라이트 모드" 는 요금제로 가지 않는다
    expect(matchTopic("라이트 모드 있어요?", anonymous)).not.toBe("pricing");
    expect(matchTopic("프로필 사진 바꾸고 싶어", anonymous)).not.toBe("pricing");
  });

  it("학습한 질문: 방문자가 자주 할 만한 질문들이 제 주제로 간다", () => {
    const learned: [string, Topic][] = [
      ["결제 수단은 뭐가 있어요?", "payment"],
      ["영수증 발급 되나요?", "payment"],
      ["세금계산서 끊어주세요", "payment"],
      ["실제로 결제되나요?", "payment"],
      ["채용 전형이 어떻게 돼요?", "hiringProcess"],
      ["면접은 몇 번 봐요?", "hiringProcess"],
      ["신입도 지원 가능해요?", "careers"],
      ["재택 근무 되나요?", "careers"],
      ["적성검사는 몇 분이에요?", "careerStatus"],
      ["기술 지원 받을 수 있어요?", "support"],
      ["전담 매니저 있어요?", "support"],
      ["서버 장애 나면 어떡해요?", "support"],
      ["직원 계정은 어떻게 만들어요?", "staffAccount"],
      ["인트라넷은 어떻게 들어가요?", "staffAccount"],
      ["엑셀 파일도 연결되나요?", "dataSources"],
      ["어떤 데이터베이스를 연결할 수 있어요?", "dataSources"],
      ["대시보드 있어요?", "dashboard"],
      ["이상치 감지는 어떻게 해요?", "dashboard"],
      ["다크모드 있어요?", "darkMode"],
      ["화면이 너무 밝아요 어둡게 할 수 있어?", "darkMode"],
      ["모바일에서도 쓸 수 있어요?", "mobile"],
      ["앱 있어요?", "mobile"],
      ["인증코드가 안 와요", "verification"],
      ["메일 인증 몇 분 안에 해야돼요?", "verification"],
      ["문의 수정할 수 있어요?", "inquiryEdit"],
      ["월간 결제로 바꾸고 싶어요", "yearly"],
      ["결제 주기 변경", "yearly"],
      ["무료 체험 기간은 얼마나 돼요?", "free"],
      ["Free 플랜 언제까지 무료예요?", "free"],
      ["첨부파일 용량 제한 있어요?", "attachments"],
      ["비밀번호 변경은 어디서 해요?", "account"],
      ["운영 시간이 어떻게 돼요?", "contact"],
      // 기존 질문도 그대로
      ["요금제 알려줘", "pricing"],
      ["팀원 몇 명까지 돼요?", "team"],
      ["구독 해지할래요", "cancel"],
      ["비밀번호 까먹었어요", "login"],
      ["답변 언제 와요?", "sla"],
    ];
    for (const [question, topic] of learned) expect(matchTopic(question, anonymous), question).toBe(topic);
  });

  it("결제 질문에는 데모라 실제 결제가 없다고 답한다 (요금제 페이지 안내와 같다)", async () => {
    const reply = await findReply("영수증 발급 되나요?", anonymous);
    expect(reply.text).toContain("실제 결제는 이루어지지 않아요");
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

  // 관리자 규칙과 기본 규칙 중 더 잘 맞는 쪽을 쓰고, 동점이면 관리자 규칙을 쓴다.
  // 흔한 낱말 하나로 걸린 관리자 규칙이 더 잘 맞는 기본 답을 가로채지 않게 한다
  it("관리자 규칙은 기본 규칙과 동점이면 이기고, 기본 규칙이 더 잘 맞으면 진다", () => {
    setCustomRules([
      { id: 8, keywords: ["환불"], answer: "관리자 환불 안내", linkLabel: null, linkTo: null, active: true, updatedAt: "" },
      { id: 9, keywords: ["결제"], answer: "관리자 결제 안내", linkLabel: null, linkTo: null, active: true, updatedAt: "" },
    ]);
    try {
      // 같은 낱말 하나로 동점: 관리자 규칙
      expect(matchTopic("환불 되나요?", anonymous)).toBe("faq-8");
      // 직전 주제가 요금제라 cancel 에 후속 가산점이 붙으면 기본 규칙이 더 잘 맞는다
      expect(matchTopic("환불 되나요?", { user: null, previousTopic: "pricing" })).toBe("cancel");
      // 기본 규칙의 더 구체적인 낱말("세금계산서", 3점)이 "결제"(2점) 하나뿐인 관리자 규칙보다 잘 맞는다
      expect(matchTopic("세금계산서 결제 문의", anonymous)).toBe("payment");
    } finally {
      setCustomRules([]);
    }
  });

  it("한 글자 키워드는 쓰지 않는다 (거의 모든 질문에 걸려 다른 답을 가로챈다)", () => {
    setCustomRules([{ id: 10, keywords: ["요"], answer: "아무 질문에나 걸리는 답", linkLabel: null, linkTo: null, active: true, updatedAt: "" }]);
    try {
      expect(matchTopic("요금제 알려줘요", anonymous)).toBe("pricing");
      expect(matchTopic("고양이 키워요", anonymous)).toBeNull();
    } finally {
      setCustomRules([]);
    }
  });

  it("채용 공고는 서버에서 읽은 공고를 나열하고, 못 읽으면 채용 페이지로 안내한다", async () => {
    vi.mocked(apiJson).mockResolvedValueOnce([
      { id: "backend-developer", group: "develop", title: "백엔드 개발자", team: "개발팀", experience: "경력 3년 이상", location: "서울 강남 | 주 2회 재택" },
      { id: "cs-manager", group: "operate", title: "고객 성공 매니저", team: "운영팀", experience: "신입", location: "서울 강남" },
    ]);
    const reply = await findReply("채용 공고 있어요?", anonymous);
    expect(reply.topic).toBe("careers");
    expect(reply.text).toContain("지금 2개 공고");
    // 경력 조건과 근무지(재택 여부)도 함께 보여 준다 ("신입도 돼요?", "재택 되나요?" 에 답이 된다)
    expect(reply.text).toContain("백엔드 개발자 · 개발팀 · 경력 3년 이상 · 서울 강남 | 주 2회 재택");
    expect(reply.text).toContain("고객 성공 매니저 · 운영팀 · 신입");
    expect(reply.links).toContainEqual({ label: "지원현황", to: "/careers/applications" });

    vi.mocked(apiJson).mockRejectedValueOnce(new Error("network"));
    const fallback = await findReply("채용하나요?", anonymous);
    expect(fallback.text).toContain("채용 페이지");
    expect(fallback.unanswered).toBeUndefined();
  });

  it("연락처와 주소는 사이트 푸터와 같은 회사 정보로 답한다", async () => {
    const contact = await findReply("전화번호 알려줘", anonymous);
    expect(contact.topic).toBe("contact");
    expect(contact.text).toContain(COMPANY.phone);
    expect(contact.text).toContain(COMPANY.email);
    const location = await findReply("회사 위치가 어디예요?", anonymous);
    expect(location.text).toContain(COMPANY_FULL_ADDRESS);
  });

  it("로그인·해지·가입 안내는 지금 사이트 기능에 맞다 (아이디 찾기, 마이페이지 탈퇴, 이메일 인증)", async () => {
    const login = await findReply("비밀번호를 잊어버렸어요", anonymous);
    expect(login.links).toContainEqual({ label: "비밀번호 재설정", to: "/reset-password" });
    expect(login.links).toContainEqual({ label: "아이디 찾기", to: "/find-id" });
    const cancel = await findReply("회원 탈퇴하고 싶어요", anonymous);
    expect(cancel.topic).toBe("cancel");
    expect(cancel.text).toContain("마이페이지");
    const signup = await findReply("가입은 어떻게 해요?", anonymous);
    expect(signup.text).toContain("인증코드");
  });

  it("문의 조회에 실패하면 My 문의 페이지로 안내한다", async () => {
    vi.mocked(apiJson).mockRejectedValueOnce(new Error("network"));
    const reply = await findReply("답변 왔어요?", { user: member, previousTopic: null });
    expect(reply.text).toContain("불러오지 못했어요");
  });
});
