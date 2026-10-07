import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE = "STAR";

// 경로별 브라우저 탭 제목 ("요금제 · STAR"). 위에서부터 처음 맞는 것을 쓴다 (구체적인 경로를 먼저 둔다)
const TITLES: [RegExp, string][] = [
  [/^\/$/, ""],
  [/^\/features$/, "기능"],
  [/^\/about\/location$/, "오시는 길"],
  [/^\/about$/, "기술 소개"],
  [/^\/pricing\/checkout$/, "결제하기"],
  [/^\/pricing$/, "요금제"],
  [/^\/careers\/applications\/\d+\/test$/, "적성검사"],
  [/^\/careers\/applications$/, "지원 현황"],
  [/^\/careers\/[^/]+\/\d+\/apply$/, "지원하기"],
  [/^\/careers(\/.*)?$/, "채용"],
  [/^\/inquiries\/new$/, "문의하기"],
  [/^\/inquiries\/history$/, "내 문의"],
  [/^\/inquiries(\/.*)?$/, "문의"],
  [/^\/login$/, "로그인"],
  [/^\/signup$/, "회원가입"],
  [/^\/find-id$/, "아이디 찾기"],
  [/^\/reset-password$/, "비밀번호 찾기"],
  [/^\/mypage\/payments\/\d+$/, "영수증"],
  [/^\/mypage$/, "마이페이지"],
  [/^\/(intranet\/)?admin\/users$/, "계정 관리"],
  [/^\/(intranet\/)?admin\/departments$/, "부서 관리"],
  [/^\/(intranet\/)?admin\/holidays$/, "공휴일 관리"],
  [/^\/(intranet\/)?admin\/inquiries/, "문의 관리"],
  [/^\/(intranet\/)?admin\/chat-questions$/, "챗봇 관리"],
  [/^\/(intranet\/)?admin\/payments/, "결제 관리"],
  [/^\/(intranet\/)?admin\/stats$/, "통계"],
  [/^\/intranet\/mypage$/, "마이페이지 · 인트라넷"],
  [/^\/intranet\/notices/, "공지사항 · 인트라넷"],
  [/^\/intranet\/schedule/, "일정 · 인트라넷"],
  [/^\/intranet\/attendance/, "근태 · 인트라넷"],
  [/^\/intranet\/department/, "부서 · 인트라넷"],
  [/^\/intranet\/careers/, "채용 관리 · 인트라넷"],
  [/^\/intranet\/approval\/new$/, "기안 작성 · 인트라넷"],
  [/^\/intranet\/approval/, "결재 · 인트라넷"],
  [/^\/board/, "게시판 · 인트라넷"],
  [/^\/intranet/, "인트라넷"],
];

export function titleFor(pathname: string): string {
  const match = TITLES.find(([pattern]) => pattern.test(pathname));
  if (!match) return `페이지를 찾을 수 없습니다 · ${SITE}`;
  return match[1] ? `${match[1]} · ${SITE}` : `${SITE} — AI 데이터 분석 플랫폼`;
}

// 경로가 바뀔 때마다 브라우저 탭 제목을 바꾼다 (탭·북마크·방문 기록에서 페이지를 구분할 수 있게)
export function PageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = titleFor(pathname);
  }, [pathname]);
  return null;
}
