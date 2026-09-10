// STAR AI 데모 챗의 답변 규칙. 지금은 키워드 매칭으로 사이트 내용을 안내하는 "규칙 기반" 봇이고,
// 나중에 실제 LLM API 를 붙일 때는 answerQuestion() 만 서버 호출로 바꾸면 위젯 UI 는 그대로 쓸 수 있다.
import { PLANS, YEARLY_DISCOUNT_PERCENT, formatPrice } from "../data/plans";

export interface ChatLink {
  label: string;
  to: string;
}

export interface BotReply {
  text: string;
  links?: ChatLink[];
  // 답변 아래에 띄울 후속 질문 칩
  suggestions?: string[];
}

interface Rule {
  keywords: string[];
  reply: BotReply;
}

export const OPENING_REPLY: BotReply = {
  text: "안녕하세요! STAR ChatBot입니다. 서비스 기능, 요금제, 가입 방법 등 궁금한 걸 물어보세요.",
  suggestions: ["어떤 기능이 있어요?", "요금제 알려줘", "무료로 써볼 수 있나요?", "문의는 어떻게 해요?"],
};

const FALLBACK_REPLY: BotReply = {
  text: "그 부분은 제가 아직 답을 준비하지 못했어요. 문의를 남겨주시면 담당자가 확인 후 답변드릴게요.",
  links: [{ label: "문의하기", to: "/inquiries" }],
  suggestions: ["어떤 기능이 있어요?", "요금제 알려줘", "회사 소개해줘"],
};

const RULES: Rule[] = [
  {
    keywords: ["안녕", "하이", "hello", "hi", "반가", "누구", "뭐야", "뭐예요", "너는"],
    reply: {
      text: "안녕하세요! 저는 STAR의 안내 도우미예요. 데이터 분석·리포트·질의응답을 AI가 대신하는 구독 서비스를 소개해 드릴게요.",
      suggestions: ["어떤 기능이 있어요?", "요금제 알려줘", "회사 소개해줘"],
    },
  },
  {
    keywords: ["기능", "할 수 있", "뭘 해", "뭐 해", "무엇을", "서비스", "제공"],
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
    keywords: ["자연어", "질의", "물어보", "sql", "쿼리"],
    reply: {
      text: "복잡한 쿼리를 몰라도 돼요. \"지난달 이탈률이 가장 높았던 요금제는?\"처럼 말로 물어보면 AI가 데이터를 찾아 근거와 함께 답하고, 이어지는 작업(예: 리포트 초안 작성)까지 도와줍니다.",
      links: [{ label: "기능 살펴보기", to: "/features" }],
      suggestions: ["요금제별 질의 횟수는?", "리포트는 어떻게 만들어져요?"],
    },
  },
  {
    keywords: ["리포트", "보고서", "레포트", "자동"],
    reply: {
      text: "팀별·주기별로 필요한 형식을 한 번만 정하면, 매일 아침 AI가 리포트를 작성해 슬랙이나 이메일로 보내드려요. 핵심 인사이트도 자동으로 요약됩니다.",
      suggestions: ["요금제별 리포트 주기는?", "어떤 기능이 있어요?"],
    },
  },
  {
    keywords: ["횟수", "주기", "몇 번", "몇번", "제한"],
    reply: {
      text:
        "플랜별 한도예요.\n" +
        "• Free — 자연어 질의 월 10회, 리포트 월 1회\n" +
        "• Lite — 질의 월 100회, 리포트 주 1회\n" +
        "• PRO — 질의 무제한, 리포트 매일\n" +
        "• SUPER — PRO 전부 + 팀 인원 무제한, 전담 매니저",
      links: [{ label: "요금제 비교", to: "/pricing" }],
      suggestions: ["요금제 가격은?", "연간 결제 할인 있어요?"],
    },
  },
  {
    keywords: ["연간", "할인", "년", "싸게"],
    reply: {
      text: `연간 결제로 바꾸면 모든 유료 플랜이 ${YEARLY_DISCOUNT_PERCENT}% 할인돼요. 요금제 페이지에서 월간/연간을 전환하면 절약 금액을 바로 볼 수 있습니다.`,
      links: [{ label: "요금제 보기", to: "/pricing" }],
      suggestions: ["요금제 가격은?", "무료로 써볼 수 있나요?"],
    },
  },
  {
    keywords: ["요금", "가격", "얼마", "플랜", "비용", "결제", "pro", "lite", "super", "프로", "라이트", "슈퍼"],
    reply: {
      // 가격은 data/plans.ts 에서 읽어 요금제 페이지와 항상 같은 값을 답한다
      text:
        "월간 기준 요금이에요.\n" +
        PLANS.map((plan) => `• ${plan.name.replace(" 플랜", "")} — ${formatPrice(plan.price)}${plan.highlighted ? " (가장 인기)" : ""}`).join("\n") +
        `\n연간 결제 시 ${YEARLY_DISCOUNT_PERCENT}% 할인됩니다.`,
      links: [{ label: "요금제 페이지", to: "/pricing" }],
      suggestions: ["무료로 써볼 수 있나요?", "요금제별 질의 횟수는?", "연간 결제 할인 있어요?"],
    },
  },
  {
    keywords: ["무료", "free", "체험", "공짜", "써볼", "시작"],
    reply: {
      text: "네! 회원가입만 하면 Free 플랜으로 바로 시작할 수 있어요. 신용카드 없이 실시간 분석(기본), 자연어 질의 월 10회, 리포트 월 1회를 써볼 수 있습니다.",
      links: [
        { label: "회원가입", to: "/signup" },
        { label: "요금제 보기", to: "/pricing" },
      ],
      suggestions: ["요금제 가격은?", "어떤 기능이 있어요?"],
    },
  },
  {
    keywords: ["가입", "회원", "계정", "등록"],
    reply: {
      text: "회원가입 페이지에서 아이디·비밀번호·이름·전화번호·이메일을 입력하면 바로 가입돼요. 가입 후 Free 플랜이 기본으로 적용됩니다.",
      links: [{ label: "회원가입", to: "/signup" }],
      suggestions: ["무료로 써볼 수 있나요?", "로그인이 안 돼요"],
    },
  },
  {
    keywords: ["로그인", "비밀번호", "아이디", "잠금", "잠겼"],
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
    keywords: ["문의", "상담", "답변", "고객센터", "연락", "질문 남기"],
    reply: {
      text: "문의 페이지에서 제목과 내용을 남기면 담당 직원이 확인 후 답변해요(파일 첨부 가능, 20MB). 답변이 오면 오른쪽 위 헤드폰 버튼에 빨간 배지로 알려드리고, My 문의에서 확인할 수 있어요.",
      links: [
        { label: "문의하기", to: "/inquiries" },
        { label: "My 문의", to: "/inquiries/history" },
      ],
      suggestions: ["답변은 얼마나 걸려요?", "첨부파일은 뭐가 되나요?"],
    },
  },
  {
    keywords: ["얼마나 걸", "언제", "며칠", "기간"],
    reply: {
      text: "보통 영업일 기준 1~2일 안에 답변드려요. 답변이 등록되면 사이트 오른쪽 위 헤드폰 버튼에 배지가 표시됩니다.",
      links: [{ label: "My 문의", to: "/inquiries/history" }],
    },
  },
  {
    keywords: ["첨부", "파일", "업로드", "용량"],
    reply: {
      text: "문의 작성 시 파일을 여러 개 첨부할 수 있고, 파일당 최대 20MB예요. 이미지·문서·압축 파일 등 일반적인 형식을 지원합니다.",
      links: [{ label: "문의하기", to: "/inquiries" }],
    },
  },
  {
    keywords: ["위치", "주소", "오시는", "찾아가", "어디", "지도"],
    reply: {
      text: "오시는 길은 소개 메뉴의 '오시는길' 페이지에서 확인할 수 있어요.",
      links: [{ label: "오시는길", to: "/about/location" }],
      suggestions: ["회사 소개해줘", "문의는 어떻게 해요?"],
    },
  },
  {
    keywords: ["기술", "스택", "스프링", "spring", "react", "리액트", "도커", "docker", "개발", "만들", "구현", "아키텍처"],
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
    keywords: ["소개", "회사", "star", "스타", "어떤 회사"],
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
    keywords: ["api", "연동", "연결", "슬랙", "slack"],
    reply: {
      text: "PRO 플랜부터 API 연동을 지원해요. 기존에 쓰던 도구와 연결해 워크플로우를 그대로 이어가고, 리포트는 슬랙·이메일로 바로 받을 수 있습니다.",
      links: [{ label: "요금제 보기", to: "/pricing" }],
    },
  },
  {
    keywords: ["보안", "권한", "안전", "개인정보"],
    reply: {
      text: "역할별로 접근 권한을 세밀하게 나눌 수 있어 민감한 데이터도 안심하고 다룰 수 있어요. 세부 권한 관리는 SUPER 플랜에 포함됩니다.",
      links: [{ label: "요금제 보기", to: "/pricing" }],
    },
  },
  {
    keywords: ["팀", "협업", "인원", "명"],
    reply: {
      text: "PRO 플랜은 최대 5명, SUPER 플랜은 인원 무제한으로 팀원과 분석 결과·리포트를 실시간으로 공유하고 함께 검토할 수 있어요.",
      links: [{ label: "요금제 보기", to: "/pricing" }],
    },
  },
  {
    keywords: ["고마", "감사", "땡큐", "thank"],
    reply: {
      text: "도움이 됐다니 기뻐요! 더 궁금한 게 있으면 언제든 물어보세요.",
      suggestions: ["요금제 알려줘", "문의는 어떻게 해요?"],
    },
  },
];

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, "");
}

// 질문에 가장 잘 맞는 규칙을 고른다: 키워드가 많이 걸린 규칙 우선, 같으면 먼저 정의된 규칙.
export function findReply(question: string): BotReply {
  const q = normalize(question);
  let best: { rule: Rule; hits: number } | null = null;
  for (const rule of RULES) {
    const hits = rule.keywords.filter((keyword) => q.includes(normalize(keyword))).length;
    if (hits > 0 && (best === null || hits > best.hits)) best = { rule, hits };
  }
  return best ? best.rule.reply : FALLBACK_REPLY;
}

// 실제 AI 처럼 잠깐 "생각하는" 시간을 둔다. LLM 연동 시 이 함수만 fetch 로 교체한다.
export function answerQuestion(question: string): Promise<BotReply> {
  const reply = findReply(question);
  const delay = 500 + Math.min(900, reply.text.length * 6);
  return new Promise((resolve) => setTimeout(() => resolve(reply), delay));
}
