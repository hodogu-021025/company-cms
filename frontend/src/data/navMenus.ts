import companyView from "../image/company_view-thumb.webp";
import inquiriesLogo from "../image/inquiries_logo.webp";
import functionLogo from "../image/function_logo.webp";
import subscribeLogo from "../image/subscribe_logo.webp";

// 사이트 메뉴 정의. 헤더(데스크탑 hover 메뉴·메가 패널·모바일 드롭다운)와 푸터가 모두 이 배열에서 그려지므로
// 메뉴를 추가/변경할 때 여기만 고치면 된다.
export interface NavSubLink {
  label: string;
  to: string;
}

export interface NavMenu {
  key: string;
  label: string;
  to: string;
  panelTitle: string;
  panelImage: string;
  panelAlt: string;
  subLinks: NavSubLink[];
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
      { label: "문의목록", to: "/inquiries/list" },
      { label: "My 문의", to: "/inquiries" },
    ],
  },
  {
    key: "careers",
    label: "채용",
    to: "/careers",
    panelTitle: "채용",
    // 채용 전용 그림이 아직 없어 문의와 같은 그림을 쓴다
    panelImage: inquiriesLogo,
    panelAlt: "채용 안내",
    subLinks: [
      { label: "채용정보", to: "/careers" },
      { label: "채용지원", to: "/careers/apply" },
    ],
  },
];
