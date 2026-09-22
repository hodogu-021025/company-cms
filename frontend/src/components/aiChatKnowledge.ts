// STAR AI 데모 챗의 답변 규칙. 키워드 매칭으로 사이트 내용을 안내하는 "규칙 기반" 봇이다.
//  - 동의어 사전으로 표현을 통일한 뒤(플랜/구독 → 요금제 등) 규칙별 키워드 점수를 매긴다.
//  - 직전 대화 주제를 기억해 "그건 얼마야?" 같은 후속 질문을 같은 주제 안에서 먼저 찾는다.
//  - 로그인한 사용자에게는 실제 요금제·문의 현황을 답한다.
//  - 관리자가 화면에서 등록한 답변 규칙(setCustomRules)은 코드 규칙보다 먼저 검사해 배포 없이 답을 늘릴 수 있다.
//  - 어떤 규칙에도 걸리지 않으면 unanswered 를 표시해 위젯이 서버에 질문을 남기게 한다.
// 나중에 실제 LLM API 를 붙일 때는 answerQuestion() 만 서버 호출로 바꾸면 위젯 UI 는 그대로 쓸 수 있다.
import type { ChatFaqRule } from "../api/chat";
import { apiJson } from "../api/client";
import type { CurrentUser, InquirySummary } from "../api/types";
import { INQUIRY_STATUS_LABEL } from "../data/inquiryStatus";
import { PLANS, YEARLY_DISCOUNT_PERCENT, describeLimits, firstPlanWith, formatPrice, planById, shortPlanName, teamText, type PlanId } from "../data/plans";

export interface ChatLink {
  label: string;
  to: string;
}

// 관리자 등록 규칙의 주제는 "faq-<id>"
export type Topic =
  | `faq-${number}`
  | "greeting"
  | "features"
  | "nlq"
  | "reports"
  | "timeSaving"
  | "limits"
  | "yearly"
  | "pricing"
  | "free"
  | "signup"
  | "login"
  | "myPlan"
  | "myInquiries"
  | "inquiry"
  | "sla"
  | "attachments"
  | "cancel"
  | "tech"
  | "company"
  | "location"
  | "api"
  | "security"
  | "team"
  | "thanks"
  | "identity"
  | "today"
  | "weather"
  | "help"
  | "stats"
  | "offTopic"
  | "banter"
  | "idle";

export interface BotReply {
  text: string;
  links?: ChatLink[];
  // 답변 아래에 띄울 후속 질문 칩
  suggestions?: string[];
  // 이 답변의 주제. 다음 질문의 맥락으로 쓰인다.
  topic?: Topic;
  // 규칙에 걸리지 않아 준비된 답이 없었음 (위젯이 서버에 질문을 남긴다)
  unanswered?: boolean;
}

export interface ChatContext {
  user: CurrentUser | null;
  previousTopic: Topic | null;
}

type Keyword = string | { text: string; weight: number };

interface Rule {
  topic: Topic;
  keywords: Keyword[];
  // 이 주제들 뒤에 이어지는 질문이면 가산점을 준다 (예: 요금제 얘기 뒤의 "횟수는?" → 한도)
  followUpOf?: Topic[];
  reply: BotReply | ((ctx: ChatContext) => BotReply | Promise<BotReply>);
}

// 같은 뜻의 표현을 첫 번째(대표) 단어로 바꿔 규칙 키워드를 단순하게 유지한다.
const SYNONYMS: string[][] = [
  ["요금제", "플랜", "구독", "plan", "가격표"],
  ["요금", "가격", "비용", "금액", "price"],
  ["리포트", "보고서", "레포트", "report"],
  ["문의", "상담", "고객센터", "질문남기", "컨택"],
  ["가입", "회원가입", "signup", "회원"],
  ["무료", "free", "공짜", "체험"],
  ["기능", "서비스"],
  ["연간", "연결제", "1년", "일년", "년간", "yearly"],
  ["팀", "협업", "인원", "멤버", "구성원"],
  ["첨부", "파일", "업로드", "attachment"],
  ["답변", "회신", "응답"],
  // 흔한 맞춤법 실수. "오늘 몇일이야"와 "답변 몇일 걸려요?"를 같은 규칙으로 받는다
  ["며칠", "몇일"],
];

// 소문자·공백 제거 뒤 동의어를 대표어로 치환. 긴 표현부터 바꿔야 "회원가입"이 "회원"에 먼저 잘리지 않는다.
const REPLACEMENTS = SYNONYMS.flatMap(([canonical, ...aliases]) => aliases.map((alias) => ({ alias: alias.toLowerCase(), canonical }))).sort(
  (a, b) => b.alias.length - a.alias.length,
);

export function canonicalize(text: string): string {
  let result = text.toLowerCase().replace(/\s+/g, "");
  for (const { alias, canonical } of REPLACEMENTS) result = result.split(alias).join(canonical);
  return result;
}

// "더 자세히", "그건?"처럼 주어가 빠진 후속 질문 표현
const FOLLOW_UP_CUES = ["자세히", "더알려", "더설명", "그건", "그거", "그게", "그건데", "이건", "다시", "무슨말", "뭔말", "예를들", "좀더"];

const NOT_LOGGED_IN = (what: string): BotReply => ({
  text: `로그인하시면 ${what} 바로 알려드릴 수 있어요.`,
  links: [
    { label: "로그인", to: "/login" },
    { label: "회원가입", to: "/signup" },
  ],
  suggestions: ["요금제 알려줘", "무료로 써볼 수 있나요?"],
});

const BILLING_LABEL = { MONTHLY: "월간", YEARLY: "연간" } as const;

// 오늘 날짜를 한국 시간 기준으로 "2026-09-14", "월요일" 로 돌려준다 (사이트 날짜 표기와 같은 형식).
// 사용자 PC 시간대가 달라도 회사 기준 날짜를 답하도록 Asia/Seoul 로 고정한다.
function todayInSeoul(now: Date = new Date()): { date: string; weekday: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", weekday: "long" })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, weekday: parts.weekday };
}

export const OPENING_REPLY: BotReply = {
  text: "안녕하세요! STAR ChatBot입니다. 서비스 기능, 요금제, 가입 방법 등 궁금한 걸 물어보세요.",
  suggestions: ["어떤 기능이 있어요?", "요금제 알려줘", "무료로 써볼 수 있나요?", "문의는 어떻게 해요?"],
};

const FALLBACK_REPLY: BotReply = {
  text: "그 부분은 제가 아직 답을 준비하지 못했어요. 질문은 담당자에게 전달해 둘게요. 급하시면 문의를 남겨주시면 확인 후 답변드립니다.",
  links: [{ label: "문의하기", to: "/inquiries" }],
  suggestions: ["어떤 기능이 있어요?", "요금제 알려줘", "회사 소개해줘"],
  unanswered: true,
};

const RULES: Rule[] = [
  {
    topic: "features",
    keywords: ["기능", "뭘할수", "뭐할수", "무엇을", "제공", "어떤걸", "할수있는게"],
    reply: {
      text:
        "STAR는 여섯 가지 핵심 기능을 제공해요.\n" +
        "• 실시간 데이터 분석 — 쌓이는 즉시 지표 갱신, 이상 징후 알림\n" +
        "• 맞춤형 자동 리포트 — 일간/주간/월간 리포트를 AI가 작성\n" +
        "• 자연어 질의응답 — SQL 없이 말로 물어보면 근거와 함께 답변\n" +
        "• API 연동 — 기존 도구와 연결\n" +
        "• 팀 협업 — 결과를 팀과 실시간 공유\n" +
        "• 보안 & 권한 관리 — 역할별 세밀한 접근 제어",
      links: [{ label: "기능 자세히 보기", to: "/features" }],
      suggestions: ["자연어 질의응답이 뭐예요?", "리포트는 어떻게 만들어져요?", "요금제 알려줘"],
    },
  },
  {
    topic: "nlq",
    keywords: [{ text: "자연어", weight: 2 }, "질의응답", "말로물어", "sql", "쿼리", "질문하면"],
    followUpOf: ["features"],
    reply: {
      text: '복잡한 쿼리를 몰라도 돼요. "지난달 이탈률이 가장 높았던 요금제는?"처럼 말로 물어보면 AI가 데이터를 찾아 근거와 함께 답하고, 이어지는 작업(예: 리포트 초안 작성)까지 도와줍니다.',
      links: [{ label: "기능 살펴보기", to: "/features" }],
      suggestions: ["요금제별 질의 횟수는?", "리포트는 어떻게 만들어져요?"],
    },
  },
  {
    topic: "reports",
    keywords: ["리포트", "자동으로", "요약"],
    followUpOf: ["features"],
    reply: {
      text: "팀별·주기별로 필요한 형식을 한 번만 정하면, 매일 아침 AI가 리포트를 작성해 슬랙이나 이메일로 보내드려요. 핵심 인사이트도 자동으로 요약됩니다.",
      suggestions: ["요금제별 리포트 주기는?", "어떤 기능이 있어요?"],
    },
  },
  {
    // "업무시간을 어떻게 줄여?" 처럼 도입 효과를 묻는 질문. 수치(35%)는 홈·기능 페이지의 STATS 와 맞춘다.
    topic: "timeSaving",
    keywords: [{ text: "업무시간", weight: 2 }, "시간줄", "시간절약", "시간단축", "시간아껴", "효율", "생산성", "절감"],
    followUpOf: ["features", "company"],
    reply: {
      text:
        "반복 업무를 AI가 대신하면서 시간이 줄어요.\n" +
        "• 자동 리포트 — 매일 아침 AI가 일간/주간 리포트를 작성해 슬랙·이메일로 보내 주니 직접 취합할 일이 없어요\n" +
        "• 자연어 질의응답 — SQL이나 데이터팀 요청 없이 말로 물어보면 바로 근거와 함께 답을 받아요\n" +
        "• 실시간 알림 — 이상 징후를 AI가 먼저 알려 줘서 대시보드를 계속 들여다보지 않아도 돼요\n" +
        "• 팀 공유 — 결과를 링크 하나로 공유해 회의·보고 준비 시간이 줄어요\n" +
        "도입 기업 기준 평균 업무 시간 35% 절감을 기록하고 있어요.",
      links: [{ label: "기능 자세히 보기", to: "/features" }],
      suggestions: ["리포트는 어떻게 만들어져요?", "무료로 써볼 수 있어요?"],
    },
  },
  {
    topic: "limits",
    keywords: [
      { text: "횟수", weight: 2 },
      { text: "한도", weight: 2 },
      { text: "제한", weight: 2 },
      { text: "몇번", weight: 2 },
      { text: "몇회", weight: 2 },
      { text: "주기", weight: 1.5 },
      "얼마나쓸",
      "몇번까지",
    ],
    followUpOf: ["pricing", "nlq", "reports", "free", "myPlan"],
    reply: {
      // 한도는 data/plans.ts 의 limits 에서 읽어 요금제 페이지와 항상 같은 값을 답한다
      text: "플랜별 한도예요.\n" + PLANS.map((plan) => `• ${describeLimits(plan)}`).join("\n"),
      links: [{ label: "요금제 비교", to: "/pricing" }],
      suggestions: ["요금제 가격은?", "연간 결제 할인 있어요?"],
    },
  },
  {
    topic: "yearly",
    keywords: ["연간", "할인", "싸게", "저렴"],
    followUpOf: ["pricing"],
    reply: {
      text: `연간 결제로 바꾸면 모든 유료 플랜이 ${YEARLY_DISCOUNT_PERCENT}% 할인돼요. 요금제 페이지에서 월간/연간을 전환하면 절약 금액을 바로 볼 수 있습니다.`,
      links: [{ label: "요금제 보기", to: "/pricing" }],
      suggestions: ["요금제 가격은?", "무료로 써볼 수 있나요?"],
    },
  },
  {
    topic: "pricing",
    keywords: ["요금", "얼마", "결제", "업그레이드", "pro", "lite", "super", "프로", "라이트", "슈퍼"],
    reply: {
      // 가격은 data/plans.ts 에서 읽어 요금제 페이지와 항상 같은 값을 답한다
      text:
        "월간 기준 요금이에요.\n" +
        PLANS.map((plan) => `• ${shortPlanName(plan)} — ${formatPrice(plan.price)}${plan.highlighted ? " (가장 인기)" : ""}`).join("\n") +
        `\n연간 결제 시 ${YEARLY_DISCOUNT_PERCENT}% 할인됩니다.`,
      links: [{ label: "요금제 페이지", to: "/pricing" }],
      suggestions: ["무료로 써볼 수 있나요?", "요금제별 질의 횟수는?", "연간 결제 할인 있어요?"],
    },
  },
  {
    topic: "free",
    keywords: ["무료", "써볼", "시작", "카드없이", "신용카드"],
    reply: {
      text: `네! 회원가입만 하면 Free 플랜으로 바로 시작할 수 있어요. 신용카드 없이 실시간 분석(기본), 자연어 질의 ${
        PLANS[0].limits.queriesPerMonth
      }회/월, 리포트 ${PLANS[0].limits.reportCadence}를 써볼 수 있습니다.`,
      links: [
        { label: "회원가입", to: "/signup" },
        { label: "요금제 보기", to: "/pricing" },
      ],
      suggestions: ["요금제 가격은?", "어떤 기능이 있어요?"],
    },
  },
  {
    topic: "signup",
    keywords: ["가입", "계정만들", "등록"],
    reply: {
      text: "회원가입 페이지에서 아이디·비밀번호·이름·전화번호·이메일을 입력하면 바로 가입돼요. 전화번호는 하이픈 없이 01012345678처럼 입력해 주세요. 가입 후 Free 플랜이 기본으로 적용됩니다.",
      links: [{ label: "회원가입", to: "/signup" }],
      suggestions: ["무료로 써볼 수 있나요?", "로그인이 안 돼요"],
    },
  },
  {
    topic: "login",
    keywords: ["로그인", "비밀번호", "아이디", "잠금", "잠겼", "password"],
    reply: {
      text: "로그인은 오른쪽 위 사용자 아이콘에서 할 수 있어요. 비밀번호를 잊으셨거나 로그인이 계속 안 되면 문의를 남겨주시면 관리자가 도와드립니다.",
      links: [
        { label: "로그인", to: "/login" },
        { label: "문의하기", to: "/inquiries" },
      ],
      suggestions: ["가입은 어떻게 해요?", "문의는 어떻게 해요?"],
    },
  },
  {
    topic: "myPlan",
    keywords: ["내요금제", "나의요금제", "현재요금제", "지금요금제", "무슨요금제", "어떤요금제", "이용중", "사용중", "쓰고있"],
    followUpOf: ["pricing", "limits"],
    reply: ({ user }) => {
      if (!user) return NOT_LOGGED_IN("현재 이용 중인 요금제를");
      const plan = planById(user.plan.toLowerCase() as PlanId);
      const billing = user.subscribed ? ` (${BILLING_LABEL[user.billingCycle]} 결제)` : "";
      const upgrade = plan.id === "free" ? " 유료 플랜으로 올리면 질의 횟수와 리포트 주기가 늘어나요." : "";
      return {
        text: `${user.fullName}님은 현재 ${plan.name}${billing}을 이용 중이에요.\n${describeLimits(plan)}.${upgrade}`,
        links: [
          { label: "마이페이지", to: "/mypage" },
          { label: "요금제 변경", to: "/pricing" },
        ],
        suggestions: plan.id === "free" ? ["요금제 가격은?", "요금제별 질의 횟수는?"] : ["연간 결제 할인 있어요?", "내 문의 답변 왔어?"],
      };
    },
  },
  {
    topic: "myInquiries",
    keywords: ["내문의", "나의문의", "답변왔", "답변됐", "답변완료", "답변있", "문의상태", "문의현황", "답변받", "답변달", "확인됐"],
    followUpOf: ["inquiry", "sla"],
    reply: async ({ user }) => {
      if (!user) return NOT_LOGGED_IN("남기신 문의의 답변 여부를");
      let list: InquirySummary[];
      try {
        list = await apiJson<InquirySummary[]>("/inquiries/mine");
      } catch {
        return { text: "문의 현황을 불러오지 못했어요. My 문의 페이지에서 직접 확인해 주세요.", links: [{ label: "My 문의", to: "/inquiries/history" }] };
      }
      if (list.length === 0) {
        return {
          text: `${user.fullName}님이 남기신 문의는 아직 없어요. 궁금한 점은 문의 페이지에서 남겨주세요.`,
          links: [{ label: "문의하기", to: "/inquiries" }],
          suggestions: ["문의는 어떻게 해요?", "답변은 얼마나 걸려요?"],
        };
      }
      const completed = list.filter((inquiry) => inquiry.status === "COMPLETED").length;
      const pending = list.length - completed;
      const latest = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      return {
        text:
          `${user.fullName}님의 문의는 총 ${list.length}건이고, 답변 완료 ${completed}건 · 대기 중 ${pending}건이에요.\n` +
          `가장 최근 문의 "${latest.subject}"는 ${INQUIRY_STATUS_LABEL[latest.status]} 상태입니다.`,
        links: [
          { label: "My 문의", to: "/inquiries/history" },
          { label: "최근 문의 보기", to: `/inquiries/${latest.id}` },
        ],
        suggestions: pending > 0 ? ["답변은 얼마나 걸려요?"] : ["문의는 어떻게 해요?"],
      };
    },
  },
  {
    topic: "inquiry",
    keywords: ["문의", "연락", "물어볼곳", "담당자"],
    reply: {
      text: "문의 페이지에서 제목과 내용을 남기면 담당 직원이 확인 후 답변해요(파일 첨부 가능, 20MB). 답변이 오면 오른쪽 위 헤드폰 버튼에 빨간 배지로 알려드리고, My 문의에서 확인할 수 있어요.",
      links: [
        { label: "문의하기", to: "/inquiries" },
        { label: "My 문의", to: "/inquiries/history" },
      ],
      suggestions: ["답변은 얼마나 걸려요?", "첨부파일은 뭐가 되나요?", "내 문의 답변 왔어?"],
    },
  },
  {
    topic: "sla",
    keywords: ["얼마나걸", "언제", "며칠", "기간", "소요"],
    followUpOf: ["inquiry", "myInquiries"],
    reply: {
      text: "보통 영업일 기준 1~2일 안에 답변드려요. 답변이 등록되면 사이트 오른쪽 위 헤드폰 버튼에 배지가 표시됩니다.",
      links: [{ label: "My 문의", to: "/inquiries/history" }],
      suggestions: ["내 문의 답변 왔어?"],
    },
  },
  {
    topic: "attachments",
    keywords: ["첨부", "용량", "확장자", "pdf", "zip", "이미지"],
    followUpOf: ["inquiry"],
    reply: {
      text: "문의 작성 시 파일을 여러 개 첨부할 수 있고, 파일당 최대 20MB예요. PDF·워드·엑셀·이미지(PNG/JPG)·ZIP 형식을 지원합니다.",
      links: [{ label: "문의하기", to: "/inquiries" }],
    },
  },
  {
    topic: "cancel",
    keywords: ["해지", "취소", "환불", "탈퇴", "그만"],
    followUpOf: ["pricing", "myPlan"],
    reply: {
      text: "요금제 변경과 구독 해지는 요금제 페이지에서 바로 할 수 있어요. 환불이나 회원 탈퇴는 문의를 남겨주시면 담당자가 처리해 드립니다.",
      links: [
        { label: "요금제 페이지", to: "/pricing" },
        { label: "문의하기", to: "/inquiries" },
      ],
      suggestions: ["내 요금제 뭐야?", "문의는 어떻게 해요?"],
    },
  },
  {
    topic: "tech",
    keywords: ["기술", "스택", "스프링", "spring", "react", "리액트", "도커", "docker", "개발", "만든", "구현", "아키텍처", "제작"],
    reply: {
      text:
        "이 사이트는 이렇게 만들어졌어요.\n" +
        "• BACKEND — Spring Boot, Spring Data JPA, Spring Security + JWT, 캐시, Gradle\n" +
        "• FRONTEND — React + TypeScript + Vite\n" +
        "• DATABASE — MySQL (Flyway 마이그레이션)\n" +
        "• CI/CD — GitHub Actions → Docker 이미지 → 서버 배포",
      links: [{ label: "기술 소개", to: "/about" }],
      suggestions: ["어떤 기능이 있어요?", "회사 소개해줘"],
    },
  },
  {
    topic: "company",
    keywords: ["소개", "회사", "star", "스타", "어떤회사"],
    reply: {
      text: "STAR는 데이터 수집부터 분석·리포트·공유까지를 AI가 대신하는 구독형 서비스예요. 1,200개 이상의 기업이 도입했고 고객 만족도 98%, 평균 업무 시간 35% 절감을 기록하고 있습니다.",
      links: [
        { label: "기술 소개", to: "/about" },
        { label: "기능 보기", to: "/features" },
      ],
      suggestions: ["어떤 기능이 있어요?", "요금제 알려줘"],
    },
  },
  {
    topic: "location",
    keywords: ["위치", "주소", "오시는", "찾아가", "어디", "지도", "오는길"],
    followUpOf: ["company"],
    reply: {
      text: "오시는 길은 소개 메뉴의 '오시는길' 페이지에서 확인할 수 있어요.",
      links: [{ label: "오시는길", to: "/about/location" }],
      suggestions: ["회사 소개해줘", "문의는 어떻게 해요?"],
    },
  },
  {
    topic: "api",
    keywords: ["api", "연동", "연결", "슬랙", "slack", "웹훅", "통합"],
    followUpOf: ["features"],
    reply: {
      text: `${shortPlanName(firstPlanWith((limits) => limits.api) ?? PLANS[2])} 플랜부터 API 연동을 지원해요. 기존에 쓰던 도구와 연결해 워크플로우를 그대로 이어가고, 리포트는 슬랙·이메일로 바로 받을 수 있습니다.`,
      links: [{ label: "요금제 보기", to: "/pricing" }],
    },
  },
  {
    topic: "security",
    keywords: ["보안", "권한", "안전", "개인정보", "암호화"],
    followUpOf: ["features"],
    reply: {
      text: `역할별로 접근 권한을 세밀하게 나눌 수 있어 민감한 데이터도 안심하고 다룰 수 있어요. 세부 권한 관리는 ${shortPlanName(
        firstPlanWith((limits) => limits.permissionControl) ?? PLANS[3],
      )} 플랜에 포함됩니다.`,
      links: [{ label: "요금제 보기", to: "/pricing" }],
    },
  },
  {
    topic: "team",
    keywords: ["팀", "몇명", "명까지", "같이쓰"],
    followUpOf: ["features", "pricing"],
    reply: {
      text: PLANS.filter((plan) => plan.limits.teamSize !== 1)
        .map((plan) => `${shortPlanName(plan)} 플랜은 ${teamText(plan)}`)
        .join(", ")
        .concat("으로 팀원과 분석 결과·리포트를 실시간으로 공유하고 함께 검토할 수 있어요."),
      links: [{ label: "요금제 보기", to: "/pricing" }],
    },
  },
  {
    topic: "thanks",
    keywords: ["고마", "감사", "땡큐", "thank"],
    reply: {
      text: "도움이 됐다니 기뻐요! 더 궁금한 게 있으면 언제든 물어보세요.",
      suggestions: ["요금제 알려줘", "문의는 어떻게 해요?"],
    },
  },
  {
    // "니 뭔데", "너 누구야?" 처럼 챗봇이 무엇인지 묻는 질문
    topic: "identity",
    keywords: [
      { text: "니뭔데", weight: 3 },
      { text: "너뭔데", weight: 3 },
      { text: "넌뭔데", weight: 3 },
      "니뭐야",
      "너뭐야",
      "넌뭐야",
      "넌누구",
      "누구세요",
      "누구야",
      "누구니",
      "누군데",
      "너는뭐",
      "넌뭐",
      "정체가",
      "정체뭐",
      "챗봇이야",
      "봇이야",
      "사람이야",
      "ai야",
      // "너는 누가 만들어준거야?" — 사이트 기술 스택(tech: "만든")이 아니라 챗봇 자신을 묻는 말
      { text: "너는누가", weight: 3 },
      { text: "너누가", weight: 3 },
      { text: "널누가", weight: 3 },
      "만들어준",
      "만든사람",
    ],
    reply: ({ user }) => ({
      text:
        "저는 STAR 개발팀이 만든 홈페이지 안내 챗봇, STAR ChatBot이에요. 서비스 기능·요금제·가입·문의 방법을 안내해 드려요." +
        (user ? " 로그인 중이시라 내 요금제와 문의 답변 여부도 바로 알려드릴 수 있어요." : " 로그인하시면 내 요금제와 문의 답변 여부도 알려드려요.") +
        "\n다만 날씨 같은 실시간 정보는 아직 알려드리지 못해요.",
      suggestions: user ? ["내 요금제 뭐야?", "내 문의 답변 왔어?", "어떤 기능이 있어요?"] : ["어떤 기능이 있어요?", "요금제 알려줘", "회사 소개해줘"],
    }),
  },
  {
    // "오늘 몇일이야", "오늘 무슨 요일이야?" — 매번 달라지는 값이라 관리자 답변 규칙(고정 문구)으로는 못 답해 코드로 계산한다.
    // "며칠"은 문의 답변 소요(sla) 규칙에도 있어, 날짜를 묻는 긴 표현에 가중치를 둔다 ("답변 며칠 걸려요?"는 sla 로 간다).
    topic: "today",
    keywords: [
      { text: "오늘며칠", weight: 3 },
      { text: "며칠이야", weight: 2 },
      { text: "무슨요일", weight: 2 },
      { text: "몇요일", weight: 2 },
      "날짜",
      "오늘이며칠",
      "today",
    ],
    reply: () => {
      const { date, weekday } = todayInSeoul();
      return {
        text: `오늘은 ${date} ${weekday}이에요.`,
        suggestions: ["어떤 기능이 있어요?", "요금제 알려줘"],
      };
    },
  },
  {
    // 실시간 날씨 데이터는 연결돼 있지 않다. 모른다고 솔직히 답하고 확인할 곳을 알려 준다 (외부 링크는 위젯이 앱 안 이동만 지원해 글로 안내).
    topic: "weather",
    keywords: [{ text: "날씨", weight: 2 }, { text: "미세먼지", weight: 2 }, "기온", "온도", "우산", "비와", "비오", "눈와", "눈오", "weather"],
    reply: {
      text: "저는 STAR 서비스 안내 챗봇이라 실시간 날씨는 확인할 수 없어요. 날씨는 기상청 날씨누리나 포털 사이트의 날씨에서 확인해 주세요.\n서비스 기능이나 요금제라면 바로 알려드릴게요!",
      suggestions: ["어떤 기능이 있어요?", "요금제 알려줘"],
    },
  },
  {
    // "너가 답할 수 있는 질문이 뭐야?", "뭘 물어볼 수 있어?" — 안내 범위를 알려 준다
    topic: "help",
    keywords: [
      { text: "답할수", weight: 2 },
      { text: "대답할수", weight: 2 },
      { text: "답변할수", weight: 2 },
      "뭘물어",
      "무슨질문",
      "어떤질문",
      "물어볼수",
      "물어봐도",
      "도움말",
      "help",
      "할줄아는",
      "할줄알아",
      "알려줄수있는",
    ],
    reply: ({ user }) => ({
      text:
        "제가 답할 수 있는 건 이런 것들이에요.\n• 서비스 기능: 자연어 질의응답, 자동 리포트, 대시보드\n• 요금제와 한도, 연간 할인, 무료 체험\n• 회원가입·로그인, 문의 방법과 답변 소요 기간\n• 회사 소개, 오시는 길, 기술 스택, 보안" +
        (user ? "\n• 로그인 중이시라 내 요금제와 내 문의 답변 여부도요" : "\n로그인하시면 내 요금제와 내 문의 답변 여부도 알려드려요.") +
        "\n날씨나 일반 상식, 번역처럼 STAR 와 관계없는 건 아직 못 해요.",
      suggestions: user ? ["어떤 기능이 있어요?", "내 요금제 뭐야?", "문의는 어떻게 해요?"] : ["어떤 기능이 있어요?", "요금제 알려줘", "문의는 어떻게 해요?"],
    }),
  },
  {
    // 홈 화면의 숫자(도입 기업 1,200+, 고객 만족도 98%, 업무 시간 절감 35%)를 묻는 질문. "왜 만족도 2%로는 부족해?" 같은 되물음도 여기로
    topic: "stats",
    keywords: [{ text: "만족도", weight: 3 }, "도입기업", "1200", "1,200", "98%", "고객사가몇", "몇개회사", "몇개기업", "몇개사"],
    reply: {
      text: "홈 화면의 숫자는 도입 기업 1,200+, 고객 만족도 98%, 업무 시간 절감 35%예요. 만족도는 도입 고객 설문 기준이고, 나머지 2%의 의견도 문의로 받아 개선에 반영하고 있어요.",
      links: [{ label: "상세기능", to: "/features" }],
      suggestions: ["어떤 기능이 있어요?", "요금제 알려줘"],
    },
  },
  {
    // 메뉴 추천, 번역, 상식처럼 STAR 와 관계없는 부탁. 모른다고 하고 안내 범위로 돌린다
    topic: "offTopic",
    keywords: ["메뉴", "맛집", "음식", "뭐먹", "먹을", "먹지", "번역", "영어로", "한국어로", "일본어로", "중국어로", "사전", "계산해", "수학", "노래", "영화", "주식", "로또"],
    reply: {
      text: "그건 제가 도와드리기 어려워요. 저는 STAR 서비스 안내 챗봇이라 메뉴 추천이나 번역, 일반 상식 같은 건 아직 못 해요.\n대신 서비스 기능·요금제·가입·문의 방법은 바로 알려드릴게요!",
      suggestions: ["어떤 기능이 있어요?", "요금제 알려줘", "회사 소개해줘"],
    },
  },
  {
    // "너 바보야?", "돈줘", "나가라" 같은 장난·핀잔에는 가볍게 받아넘기고 안내 범위로 돌린다
    topic: "banter",
    keywords: ["바보", "멍청", "못하는구나", "못하네", "못하냐", "쓸모없", "돈줘", "돈내놔", "나가라", "나가줘", "꺼져"],
    reply: {
      text: "아직 부족한 점이 많죠. 저는 STAR 서비스 안내에 특화된 챗봇이라 그 밖의 일은 잘 못 해요. 대신 기능·요금제·가입·문의 방법은 확실히 답해 드릴게요!",
      suggestions: ["어떤 기능이 있어요?", "요금제 알려줘", "문의는 어떻게 해요?"],
    },
  },
  {
    topic: "greeting",
    keywords: ["안녕", "하이", "hello", "반가"],
    reply: ({ user }) => ({
      text: `${user ? `안녕하세요, ${user.fullName}님!` : "안녕하세요!"} 저는 STAR의 안내 도우미예요. 데이터 분석·리포트·질의응답을 AI가 대신하는 구독 서비스를 소개해 드릴게요.`,
      suggestions: user ? ["내 요금제 뭐야?", "내 문의 답변 왔어?", "어떤 기능이 있어요?"] : ["어떤 기능이 있어요?", "요금제 알려줘", "회사 소개해줘"],
    }),
  },
  {
    // "뭐해?", "뭐함", "뭐하니" 같은 잡담. 매칭은 공백만 지운 부분 일치라 "뭐해?"·"뭐해!" 도 "뭐해" 에 걸린다.
    topic: "idle",
    keywords: ["뭐해", "뭐함", "뭐하니"],
    reply: {
      text: "회원님의 질문에 최상의 답변을 하기 위해 항상 대기 중입니다!",
      suggestions: ["어떤 기능이 있어요?", "요금제 알려줘"],
    },
  },
];

const RULE_BY_TOPIC = new Map(RULES.map((rule) => [rule.topic, rule]));

// 관리자가 등록한 규칙. 위젯이 처음 열릴 때 서버에서 받아 넣는다. 관리자가 일부러 만든 답이므로
// 코드 규칙과 점수가 같으면 이쪽이 이기도록 앞에 둔다.
let customRules: Rule[] = [];

export function setCustomRules(rules: ChatFaqRule[]) {
  customRules = rules
    .filter((rule) => rule.active && rule.keywords.length > 0)
    .map((rule) => ({
      topic: `faq-${rule.id}` as const,
      keywords: rule.keywords,
      reply: {
        text: rule.answer,
        links: rule.linkLabel && rule.linkTo ? [{ label: rule.linkLabel, to: rule.linkTo }] : undefined,
      },
    }));
}

function allRules(): Rule[] {
  return customRules.length > 0 ? [...customRules, ...RULES] : RULES;
}

function ruleByTopic(topic: Topic): Rule | undefined {
  return RULE_BY_TOPIC.get(topic) ?? customRules.find((rule) => rule.topic === topic);
}

function keywordWeight(keyword: Keyword): number {
  if (typeof keyword !== "string") return keyword.weight;
  // 긴 표현일수록 우연히 걸릴 확률이 낮으므로 더 믿는다
  return keyword.length >= 4 ? 2 : 1;
}

function keywordText(keyword: Keyword): string {
  return canonicalize(typeof keyword === "string" ? keyword : keyword.text);
}

function score(rule: Rule, question: string, previousTopic: Topic | null): number {
  let total = 0;
  for (const keyword of rule.keywords) {
    if (question.includes(keywordText(keyword))) total += keywordWeight(keyword);
  }
  if (total === 0) return 0;
  if (previousTopic && rule.followUpOf?.includes(previousTopic)) total += 1;
  // 같은 주제를 이어가는 질문은 동점일 때 우선
  if (previousTopic === rule.topic) total += 0.5;
  return total;
}

// 질문에 가장 잘 맞는 규칙의 주제를 고른다. 점수가 같으면 먼저 정의된 규칙.
// 아무 규칙에도 걸리지 않아도 "더 자세히"처럼 이어지는 표현이면 직전 주제를 다시 쓴다.
export function matchTopic(question: string, ctx: ChatContext): Topic | null {
  const q = canonicalize(question);
  let best: { topic: Topic; score: number } | null = null;
  for (const rule of allRules()) {
    const s = score(rule, q, ctx.previousTopic);
    if (s > 0 && (best === null || s > best.score)) best = { topic: rule.topic, score: s };
  }
  if (best) return best.topic;
  if (ctx.previousTopic && FOLLOW_UP_CUES.some((cue) => q.includes(canonicalize(cue)))) return ctx.previousTopic;
  return null;
}

export async function findReply(question: string, ctx: ChatContext): Promise<BotReply> {
  const topic = matchTopic(question, ctx);
  if (!topic) return FALLBACK_REPLY;
  const rule = ruleByTopic(topic);
  if (!rule) return FALLBACK_REPLY;
  const reply = typeof rule.reply === "function" ? await rule.reply(ctx) : rule.reply;
  return { ...reply, topic };
}

// 실제 AI 처럼 잠깐 "생각하는" 시간을 둔다. LLM 연동 시 이 함수만 fetch 로 교체한다.
export async function answerQuestion(question: string, ctx: ChatContext): Promise<BotReply> {
  const [reply] = await Promise.all([findReply(question, ctx), new Promise((resolve) => setTimeout(resolve, 500))]);
  const extra = Math.min(700, reply.text.length * 5);
  if (extra > 0) await new Promise((resolve) => setTimeout(resolve, extra));
  return reply;
}
