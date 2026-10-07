import companyView from "../image/company_view-thumb.webp";
import inquiriesLogo from "../image/inquiries_logo.webp";
import careersLogo from "../image/careers_logo.webp";
import functionLogo from "../image/function_logo.webp";
import subscribeLogo from "../image/subscribe_logo.webp";

// 사이트 메뉴 정의. 헤더(공개: hover 메가 패널 / 인트라넷: hover 드롭다운·세부 메뉴 띠, 모바일 드롭다운)와 푸터가 모두 이 배열에서 그려지므로
// 메뉴를 추가/변경할 때 여기만 고치면 된다.
export interface NavSubLink {
  label: string;
  to: string;
  // 있으면 이 역할 중 하나를 가진 사용자에게만 보인다 (예: 휴가 승인은 팀장·관리자)
  roles?: string[];
}

export interface NavMenu {
  key: string;
  label: string;
  to: string;
  // 공개 헤더의 확장(메가) 패널에 띄우는 제목과 사진. 인트라넷 메뉴는 작은 드롭다운이라 없다
  panelTitle?: string;
  panelImage?: string;
  panelAlt?: string;
  subLinks: NavSubLink[];
  // 있으면 이 역할 중 하나를 가진 사용자에게만 메뉴 전체가 보인다 (예: 인트라넷의 채용은 팀장·관리자)
  roles?: string[];
}

export const NAV_MENUS: NavMenu[] = [
  { key: "features", label: "기능", to: "/features", panelTitle: "기능", panelImage: functionLogo, panelAlt: "기능 소개", subLinks: [{ label: "상세기능", to: "/features" }] },
  { key: "pricing", label: "구독", to: "/pricing", panelTitle: "구독", panelImage: subscribeLogo, panelAlt: "구독 요금제", subLinks: [{ label: "요금제", to: "/pricing" }] },
  {
    key: "about",
    label: "소개",
    to: "/about",
    panelTitle: "소개",
    panelImage: companyView,
    panelAlt: "회사 전경",
    subLinks: [
      { label: "기술소개", to: "/about" },
      { label: "오시는길", to: "/about/location" },
    ],
  },
  {
    key: "inquiries",
    label: "문의",
    to: "/inquiries",
    panelTitle: "문의",
    panelImage: inquiriesLogo,
    panelAlt: "문의하기",
    subLinks: [
      { label: "문의하기", to: "/inquiries/new" },
      { label: "My 문의", to: "/inquiries/history" },
    ],
  },
  {
    key: "careers",
    label: "채용",
    to: "/careers",
    panelTitle: "채용",
    panelImage: careersLogo,
    panelAlt: "채용 안내",
    subLinks: [
      { label: "채용공고", to: "/careers" },
      // 로그인한 회원이 자기 지원서의 진행 상태를 본다 (로그인 전이면 페이지가 안내한다)
      { label: "지원현황", to: "/careers/applications" },
    ],
  },
];

// 인트라넷(직원 전용) 상단 메뉴. /intranet 아래(및 사내 게시판 /board)에 있을 때 헤더가 공개 메뉴 대신 이것을 그린다.
export const INTRANET_MENUS: NavMenu[] = [
  {
    key: "in-notices",
    label: "공지",
    to: "/intranet/notices",
    // 팀 공지는 공지 화면의 범위 탭(?scope=team)으로 바로 연다
    subLinks: [
      { label: "전체 공지", to: "/intranet/notices" },
      { label: "팀 공지", to: "/intranet/notices?scope=team" },
    ],
  },
  {
    key: "in-board",
    label: "게시판",
    to: "/board",
    subLinks: [
      { label: "전체 글", to: "/board" },
      { label: "내 글", to: "/board/my" },
      { label: "글 작성", to: "/board/new" },
    ],
  },
  {
    key: "in-department",
    label: "부서",
    to: "/intranet/department",
    subLinks: [
      { label: "내 부서", to: "/intranet/department" },
      { label: "조직도", to: "/intranet/department/chart" },
    ],
  },
  { key: "in-schedule", label: "일정", to: "/intranet/schedule", subLinks: [{ label: "일정표", to: "/intranet/schedule" }] },
  // 팀 근태는 팀장·관리자가 가장 자주 여는 화면이라 맨 위에 둔다
  { key: "in-attendance", label: "근태", to: "/intranet/attendance", subLinks: [
      { label: "팀 근태", to: "/intranet/attendance/team", roles: ["ROLE_MANAGER", "ROLE_ADMIN"] },
      { label: "출퇴근 기록", to: "/intranet/attendance" },
      { label: "휴가 신청", to: "/intranet/attendance/leave" },
      { label: "휴가 승인", to: "/intranet/attendance/approvals", roles: ["ROLE_MANAGER", "ROLE_ADMIN"] },
    ],
  },
  { key: "in-approval", label: "결재", to: "/intranet/approval", subLinks: [{ label: "결재함", to: "/intranet/approval" }, { label: "기안하기", to: "/intranet/approval/new" }] },
  // 채용: 팀장은 자기 부서 직군의 지원서·적성검사 문항을, 관리자는 전부 다룬다
  {
    key: "in-careers",
    label: "채용",
    to: "/intranet/careers",
    roles: ["ROLE_MANAGER", "ROLE_ADMIN"],
    subLinks: [
      { label: "채용 관리", to: "/intranet/careers" },
      { label: "공고 관리", to: "/intranet/careers/postings" },
      { label: "문제 관리", to: "/intranet/careers/questions" },
    ],
  },
];

// 인트라넷 화면인지(헤더·푸터가 모드를 바꾸는 기준). 사내 게시판(/board)은 인트라넷의 일부다.
export function isIntranetPath(pathname: string): boolean {
  return pathname === "/intranet" || pathname.startsWith("/intranet/") || pathname === "/board" || pathname.startsWith("/board/");
}

// 직원이 일하는 화면(인트라넷과 관리 화면 /admin). 고객용 떠 있는 버튼(문의, STAR ChatBot)은 여기서 숨긴다
// (관리 화면의 표·드롭다운을 가리지 않게)
export function isStaffWorkPath(pathname: string): boolean {
  return isIntranetPath(pathname) || pathname === "/admin" || pathname.startsWith("/admin/");
}

// 관리 메뉴("관리 ▾" 드롭다운과 모바일 목록). 같은 페이지가 /admin/... 과 /intranet/admin/... 두 경로에
// 걸려 있어서, 인트라넷에서 관리 메뉴를 열어도 인트라넷 헤더가 유지된다.
// roles 가 없는 항목은 관리자 전용, 있으면 그 역할(과 관리자)에게도 보인다 (문의 관리는 직원도 답변한다)
export const ADMIN_MENUS: NavSubLink[] = [
  { label: "계정 관리", to: "/admin/users" },
  { label: "부서 관리", to: "/admin/departments" },
  { label: "공휴일 관리", to: "/admin/holidays" },
  { label: "문의 관리", to: "/admin/inquiries", roles: ["ROLE_EMPLOYEE"] },
  { label: "챗봇 관리", to: "/admin/chat-questions" },
  { label: "결제 관리", to: "/admin/payments" },
  { label: "통계", to: "/admin/stats" },
];

// 이 사용자에게 보일 관리 메뉴 (관리자는 전부, 직원은 roles 로 열린 항목만, 그 밖에는 없음)
export function adminMenusFor(roles: string[] | undefined): NavSubLink[] {
  if (!roles) return [];
  if (roles.includes("ROLE_ADMIN")) return ADMIN_MENUS;
  return ADMIN_MENUS.filter((item) => item.roles?.some((role) => roles.includes(role)));
}

export function adminPath(to: string, intranet: boolean): string {
  return intranet ? `/intranet${to}` : to;
}

// 현재 경로가 이 관리 메뉴 항목(어느 모드든)에 해당하는지
export function isAdminPathActive(pathname: string, to: string): boolean {
  return [to, `/intranet${to}`].some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
