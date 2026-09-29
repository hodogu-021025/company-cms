// 공고 제목으로 주소(영어 소문자·숫자·하이픈)를 만든다. 예: "백엔드 개발자 (Spring Boot)" → "backend-developer".
//  1. 괄호 안(기술 스택 같은 덧붙임)은 뺀다. 괄호 밖에 글자가 없을 때만 괄호 안을 쓴다
//  2. 한글은 채용 용어 사전(JOB_TERMS)에서 가장 긴 말부터 찾아 영어로 바꾼다 ("고객지원" → customer-support)
//  3. 사전에 없는 한글은 국어의 로마자 표기법을 음절 단위로 단순하게 옮긴다 (소리 변화는 따지지 않는다)
//  4. 영어·숫자는 소문자로 그대로 두고, 나머지 글자는 하이픈 하나로 묶는다

// 채용공고 제목에 자주 나오는 말. 새 직무가 로마자로 어색하게 나오면 여기에 더한다
const JOB_TERMS: Record<string, string> = {
  // 직무·분야
  백엔드: "backend",
  프론트엔드: "frontend",
  풀스택: "fullstack",
  모바일: "mobile",
  안드로이드: "android",
  웹: "web",
  앱: "app",
  데이터: "data",
  인공지능: "ai",
  머신러닝: "machine-learning",
  딥러닝: "deep-learning",
  클라우드: "cloud",
  인프라: "infrastructure",
  플랫폼: "platform",
  시스템: "system",
  네트워크: "network",
  보안: "security",
  품질: "quality",
  테스트: "test",
  서비스: "service",
  운영: "operations",
  고객지원: "customer-support",
  고객: "customer",
  지원: "support",
  영업: "sales",
  사업개발: "business-development",
  사업: "business",
  전략: "strategy",
  제휴: "partnership",
  마케팅: "marketing",
  그로스: "growth",
  퍼포먼스: "performance",
  브랜드: "brand",
  콘텐츠: "content",
  커뮤니티: "community",
  디자인: "design",
  기획: "planning",
  프로덕트: "product",
  제품: "product",
  연구: "research",
  분석: "analysis",
  개발: "development",
  인사: "hr",
  채용: "recruiting",
  재무: "finance",
  회계: "accounting",
  법무: "legal",
  // 사람·직급
  개발자: "developer",
  엔지니어: "engineer",
  분석가: "analyst",
  사이언티스트: "scientist",
  연구원: "researcher",
  디자이너: "designer",
  기획자: "planner",
  매니저: "manager",
  담당자: "specialist",
  관리자: "administrator",
  아키텍트: "architect",
  컨설턴트: "consultant",
  코디네이터: "coordinator",
  어시스턴트: "assistant",
  에디터: "editor",
  리드: "lead",
  팀장: "team-lead",
  팀: "team",
  인턴: "intern",
  신입: "junior",
  주니어: "junior",
  시니어: "senior",
  경력: "experienced",
  // 고용·시기
  정규직: "full-time",
  계약직: "contract",
  파트타임: "part-time",
  상반기: "first-half",
  하반기: "second-half",
};

// 긴 말부터 맞춰 봐야 "고객지원"이 "고객"+"지원"으로 쪼개지지 않는다
const TERMS_BY_LENGTH = Object.keys(JOB_TERMS).sort((a, b) => b.length - a.length);

const INITIALS = ["g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h"];
const MEDIALS = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"];
// 받침은 음절 끝소리로 (ㄱ·ㄲ·ㄳ·ㄺ·ㅋ → k, ㄷ·ㅅ·ㅆ·ㅈ·ㅊ·ㅌ·ㅎ → t, ㄹ 계열 → l 등)
const FINALS = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"];

const HANGUL_FIRST = 0xac00;
const HANGUL_LAST = 0xd7a3;

function isHangul(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0;
  return code >= HANGUL_FIRST && code <= HANGUL_LAST;
}

function romanizeSyllable(ch: string): string {
  const offset = (ch.codePointAt(0) ?? 0) - HANGUL_FIRST;
  return INITIALS[Math.floor(offset / (21 * 28))] + MEDIALS[Math.floor((offset % (21 * 28)) / 28)] + FINALS[offset % 28];
}

// 붙어 있는 한글 한 덩어리를 영어 조각들로: 사전에 있는 말은 영어로, 그 사이에 남은 글자는 로마자 한 조각으로
function translateHangul(run: string): string[] {
  const parts: string[] = [];
  let pending = "";
  let i = 0;
  while (i < run.length) {
    const term = TERMS_BY_LENGTH.find((t) => run.startsWith(t, i));
    if (term) {
      if (pending) parts.push(pending);
      pending = "";
      parts.push(JOB_TERMS[term]);
      i += term.length;
    } else {
      pending += romanizeSyllable(run[i]);
      i += 1;
    }
  }
  if (pending) parts.push(pending);
  return parts;
}

// 괄호 안을 뺀 제목. 괄호 밖이 비면 괄호만 걷어 낸 원래 제목
function withoutParentheses(text: string): string {
  const outside = text.replace(/[(（[【][^)）\]】]*[)）\]】]/g, " ");
  return /[0-9A-Za-z가-힣]/.test(outside) ? outside : text.replace(/[()（）[\]【】]/g, " ");
}

export const SLUG_MAX_LENGTH = 80;

export function slugify(text: string): string {
  const parts: string[] = [];
  // 한글 덩어리 / 영어·숫자 덩어리로 나누고, 그 밖의 글자는 경계로만 쓴다
  for (const token of withoutParentheses(text).toLowerCase().match(/[가-힣]+|[a-z0-9]+/g) ?? []) {
    if (isHangul(token[0])) parts.push(...translateHangul(token));
    else parts.push(token);
  }
  const slug = parts.join("-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (slug.length <= SLUG_MAX_LENGTH) return slug;
  // 너무 길면 단어 경계에서 자른다
  const cut = slug.slice(0, SLUG_MAX_LENGTH);
  const lastDash = cut.lastIndexOf("-");
  return (lastDash > 0 ? cut.slice(0, lastDash) : cut).replace(/-$/, "");
}
