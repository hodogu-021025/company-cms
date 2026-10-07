import { lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAdmin } from "./auth/RequireAdmin";
import { RequireManager } from "./auth/RequireManager";
import { RequireAuth } from "./auth/RequireAuth";
import { RequireEmployee } from "./auth/RequireEmployee";
import { HomePage } from "./pages/HomePage";
import { ThemeProvider } from "./theme/ThemeProvider";

import { LogoLoader } from "./components/LogoLoader";
import { InquiryFloatingButton } from "./components/InquiryFloatingButton";
import { AiChatWidget } from "./components/AiChatWidget";
import { CustomCursor } from "./components/CustomCursor";
import { ScrollToTop } from "./components/ScrollToTop";
import { VisitTracker } from "./components/VisitTracker";
import { PageTitle } from "./components/PageTitle";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { loadWithReload } from "./lib/lazyRetry";
import { Footer } from "./components/Footer";
import { IntranetOverlays } from "./components/intranet/IntranetOverlays";
// 첫 화면(HomePage)만 메인 번들에 두고 나머지 페이지는 라우트에 처음 진입할 때 내려받는다.
// 페이지 파일들이 named export라 React.lazy가 요구하는 default export 형태로 감싼다.
function lazyPage<T extends Record<string, ComponentType<object>>>(
  loader: () => Promise<T>,
  name: keyof T,
) {
  // 배포 뒤 예전 페이지 파일을 못 받으면 한 번 새로고침한다 (lib/lazyRetry)
  return lazy(() => loadWithReload(loader).then((module) => ({ default: module[name] })));
}

const PostListPage = lazyPage(() => import("./pages/PostListPage"), "PostListPage");
const MyPostsPage = lazyPage(() => import("./pages/MyPostsPage"), "MyPostsPage");
const PostWritePage = lazyPage(() => import("./pages/PostWritePage"), "PostWritePage");
const PostDetailPage = lazyPage(() => import("./pages/PostDetailPage"), "PostDetailPage");
const LoginPage = lazyPage(() => import("./pages/LoginPage"), "LoginPage");
const SignupPage = lazyPage(() => import("./pages/SignupPage"), "SignupPage");
const FindIdPage = lazyPage(() => import("./pages/FindIdPage"), "FindIdPage");
const ResetPasswordPage = lazyPage(() => import("./pages/ResetPasswordPage"), "ResetPasswordPage");
const AboutPage = lazyPage(() => import("./pages/AboutPage"), "AboutPage");
const LocationPage = lazyPage(() => import("./pages/LocationPage"), "LocationPage");
const FeaturesPage = lazyPage(() => import("./pages/FeaturesPage"), "FeaturesPage");
const PricingPage = lazyPage(() => import("./pages/PricingPage"), "PricingPage");
const NoticesPage = lazyPage(() => import("./pages/NoticesPage"), "NoticesPage");
const InquiryMainPage = lazyPage(() => import("./pages/InquiryMainPage"), "InquiryMainPage");
const InquiryFormPage = lazyPage(() => import("./pages/InquiryFormPage"), "InquiryFormPage");
const InquiryHistoryPage = lazyPage(() => import("./pages/InquiryHistoryPage"), "InquiryHistoryPage");
const InquiryEditPage = lazyPage(() => import("./pages/InquiryEditPage"), "InquiryEditPage");
const InquiryDetailPage = lazyPage(() => import("./pages/InquiryDetailPage"), "InquiryDetailPage");
const InquiryAdminListPage = lazyPage(() => import("./pages/admin/InquiryAdminListPage"), "InquiryAdminListPage");
const MyPage = lazyPage(() => import("./pages/MyPage"), "MyPage");
const UserAdminPage = lazyPage(() => import("./pages/admin/UserAdminPage"), "UserAdminPage");
const CareersPage = lazyPage(() => import("./pages/CareersPage"), "CareersPage");
const CareerGroupPage = lazyPage(() => import("./pages/CareerGroupPage"), "CareerGroupPage");
const MyApplicationsPage = lazyPage(() => import("./pages/MyApplicationsPage"), "MyApplicationsPage");
const AptitudeTestPage = lazyPage(() => import("./pages/AptitudeTestPage"), "AptitudeTestPage");
const CareerPostingPage = lazyPage(() => import("./pages/CareerPostingPage"), "CareerPostingPage");
const CareerApplyPage = lazyPage(() => import("./pages/CareerApplyPage"), "CareerApplyPage");
const CareerApplicationAdminPage = lazyPage(() => import("./pages/admin/CareerApplicationAdminPage"), "CareerApplicationAdminPage");
const AptitudeQuestionAdminPage = lazyPage(() => import("./pages/admin/AptitudeQuestionAdminPage"), "AptitudeQuestionAdminPage");
const CareerPostingAdminPage = lazyPage(() => import("./pages/admin/CareerPostingAdminPage"), "CareerPostingAdminPage");
// props 를 받는 페이지라 lazyPage(프롭 없는 컴포넌트 전용) 대신 직접 감싼다
const IntranetHomePage = lazyPage(() => import("./pages/intranet/IntranetHomePage"), "IntranetHomePage");
const SchedulePage = lazyPage(() => import("./pages/intranet/SchedulePage"), "SchedulePage");
const AttendancePage = lazyPage(() => import("./pages/intranet/AttendancePage"), "AttendancePage");
const LeavePage = lazyPage(() => import("./pages/intranet/LeavePage"), "LeavePage");
const LeaveApprovalPage = lazyPage(() => import("./pages/intranet/LeaveApprovalPage"), "LeaveApprovalPage");
const ApprovalBoxPage = lazyPage(() => import("./pages/intranet/ApprovalBoxPage"), "ApprovalBoxPage");
const ApprovalWritePage = lazyPage(() => import("./pages/intranet/ApprovalWritePage"), "ApprovalWritePage");
const ApprovalDetailPage = lazyPage(() => import("./pages/intranet/ApprovalDetailPage"), "ApprovalDetailPage");
const TeamAttendancePage = lazyPage(() => import("./pages/intranet/TeamAttendancePage"), "TeamAttendancePage");
const MyDepartmentPage = lazyPage(() => import("./pages/intranet/MyDepartmentPage"), "MyDepartmentPage");
const OrgChartPage = lazyPage(() => import("./pages/intranet/OrgChartPage"), "OrgChartPage");
const DepartmentAdminPage = lazyPage(() => import("./pages/admin/DepartmentAdminPage"), "DepartmentAdminPage");
const HolidayAdminPage = lazyPage(() => import("./pages/admin/HolidayAdminPage"), "HolidayAdminPage");
const NotFoundPage = lazyPage(() => import("./pages/NotFoundPage"), "NotFoundPage");
const ChatQuestionAdminPage = lazyPage(() => import("./pages/admin/ChatQuestionAdminPage"), "ChatQuestionAdminPage");
const CheckoutPage = lazyPage(() => import("./pages/CheckoutPage"), "CheckoutPage");
const PaymentReceiptPage = lazyPage(() => import("./pages/PaymentReceiptPage"), "PaymentReceiptPage");
const PaymentAdminPage = lazyPage(() => import("./pages/admin/PaymentAdminPage"), "PaymentAdminPage");
const StatsAdminPage = lazyPage(() => import("./pages/admin/StatsAdminPage"), "StatsAdminPage");

// 예전 공개 공지 상세 주소(/notices/:id)는 인트라넷 글 상세로 보낸다 (직원이 아니면 거기서 로그인·권한 안내가 뜬다)
function NoticeRedirect() {
  const { id } = useParams();
  return <Navigate to={`/board/${id}`} replace />;
}

function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

function authed(page: ReactNode) {
  return <RequireAuth>{page}</RequireAuth>;
}

// 인트라넷(직원 전용) 화면
function intranet(page: ReactNode) {
  return <RequireEmployee>{page}</RequireEmployee>;
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          {/* 링크로 페이지를 옮기면 맨 위에서 시작한다 (뒤로 가기는 보던 자리 유지) */}
          <ScrollToTop />
          {/* 공개 화면을 열 때마다 방문 신호를 보낸다 (관리자 통계의 방문자 수) */}
          <VisitTracker />
          {/* 경로마다 브라우저 탭 제목 ("요금제 · STAR") */}
          <PageTitle />
          {/* 로고 모양 커스텀 커서 (마우스 기기에서만, 인트라넷 제외) — 경로를 봐야 해서 라우터 안에 둔다 */}
          <CustomCursor />
          {/* 오른쪽 위 고정 버튼들(위: 문의/답변 알림, 아래: STAR AI 채팅): 모든 페이지에서 보인다.
              마이페이지는 헤더의 사용자 아이콘으로 간다. */}
          <InquiryFloatingButton />
          <AiChatWidget />
          {/* 인트라넷 화면의 왼쪽 오늘 할 일 카드 묶음과 오른쪽 위 사내 채팅 버튼 (직원·관리자, 인트라넷에서만 내려받는다) */}
          <IntranetOverlays />
          {/* 내용이 짧은 페이지에서도 푸터가 화면 바닥에 붙도록 본문을 flex: 1 로 늘린다 */}
          <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
          <div style={{ flex: 1 }}>
          {/* 화면에서 예상 못 한 오류가 나도 사이트 전체가 하얗게 비지 않게 안내를 보여 준다. 다른 경로로 옮기면 다시 그린다 */}
          <RouteErrorBoundary>
          <Suspense fallback={<LogoLoader style={{ padding: "80px 0" }} />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              {/* 사내 게시판·공지는 직원·관리자 전용. 예전 공개 공지 주소(/notices)는 인트라넷 공지로 보낸다 */}
              <Route path="/board" element={intranet(<PostListPage />)} />
              <Route path="/board/my" element={intranet(<MyPostsPage />)} />
              <Route path="/mypage" element={authed(<MyPage />)} />
              {/* 모의 결제 영수증 (본인 결제만) */}
              <Route path="/mypage/payments/:id" element={authed(<PaymentReceiptPage />)} />
              <Route path="/board/new" element={intranet(<PostWritePage />)} />
              <Route path="/board/:id" element={intranet(<PostDetailPage />)} />
              <Route path="/board/:id/edit" element={intranet(<PostWritePage />)} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/find-id" element={<FindIdPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/about/location" element={<LocationPage />} />
              <Route path="/features" element={<FeaturesPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              {/* 모의 결제창: 요금제에서 고른 플랜·주기를 테스트 카드로 결제 */}
              <Route path="/pricing/checkout" element={authed(<CheckoutPage />)} />
              <Route path="/notices" element={<Navigate to="/intranet/notices" replace />} />
              <Route path="/notices/:id" element={<NoticeRedirect />} />
              <Route path="/careers" element={<CareersPage />} />
              {/* 지원현황(내 지원서). 정적 경로라 아래 /careers/:group 보다 먼저 잡힌다. 로그인 전에는 페이지가 안내한다 */}
              <Route path="/careers/applications" element={<MyApplicationsPage />} />
              {/* 적성검사 (본인 지원서, 로그인 필요) */}
              <Route path="/careers/applications/:id/test" element={authed(<AptitudeTestPage />)} />
              {/* 직군별 공고 목록과 공고 상세. 지원은 공고 상세의 "지원하기"로 들어가며 로그인이 필요하다 */}
              <Route path="/careers/:group" element={<CareerGroupPage />} />
              <Route path="/careers/:group/:id" element={<CareerPostingPage />} />
              <Route path="/careers/:group/:id/apply" element={authed(<CareerApplyPage />)} />
              {/* 인트라넷: 헤더가 공지·게시판·일정·근태·결재 메뉴로 바뀐다 (data/navMenus.ts INTRANET_MENUS). 게시판은 기존 /board */}
              <Route path="/intranet" element={intranet(<IntranetHomePage />)} />
              {/* 인트라넷 안에서 연 마이페이지: 같은 화면이지만 경로가 /intranet 아래라 헤더가 인트라넷 모드를 유지한다 */}
              <Route path="/intranet/mypage" element={intranet(<MyPage />)} />
              <Route path="/intranet/notices" element={intranet(<NoticesPage />)} />
              <Route path="/intranet/schedule" element={intranet(<SchedulePage />)} />
              <Route path="/intranet/attendance" element={intranet(<AttendancePage />)} />
              <Route path="/intranet/attendance/leave" element={intranet(<LeavePage />)} />
              <Route path="/intranet/attendance/approvals" element={intranet(<LeaveApprovalPage />)} />
              {/* 팀 근태·근태 정정 승인: 팀장(자기 부서)과 관리자(전체) */}
              <Route path="/intranet/attendance/team" element={<RequireManager><TeamAttendancePage /></RequireManager>} />
              <Route path="/intranet/department" element={intranet(<MyDepartmentPage />)} />
              <Route path="/intranet/department/chart" element={intranet(<OrgChartPage />)} />
              <Route path="/intranet/approval" element={intranet(<ApprovalBoxPage />)} />
              <Route path="/intranet/approval/new" element={intranet(<ApprovalWritePage />)} />
              <Route path="/intranet/approval/:id" element={intranet(<ApprovalDetailPage />)} />
              <Route path="/intranet/approval/:id/edit" element={intranet(<ApprovalWritePage />)} />
              <Route path="/inquiries" element={<InquiryMainPage />} />
              <Route path="/inquiries/new" element={authed(<InquiryFormPage />)} />
              <Route path="/inquiries/history" element={<InquiryHistoryPage />} />
              {/* 예전 공개 문의 목록 주소: 문의는 공개하지 않아 내 문의로 보낸다 */}
              <Route path="/inquiries/list" element={<Navigate to="/inquiries/history" replace />} />
              <Route path="/inquiries/:id/edit" element={authed(<InquiryEditPage />)} />
              <Route path="/inquiries/:id" element={authed(<InquiryDetailPage />)} />
              <Route
                path="/admin/users"
                element={
                  <RequireAdmin>
                    <UserAdminPage />
                  </RequireAdmin>
                }
              />
              <Route
                path="/admin/inquiries"
                element={
                  // 문의 관리는 직원도 연다 (답변). 문의자 연락처는 서버가 관리자에게만 보여준다
                  <RequireEmployee>
                    <InquiryAdminListPage />
                  </RequireEmployee>
                }
              />
              <Route
                path="/admin/chat-questions"
                element={
                  <RequireAdmin>
                    <ChatQuestionAdminPage />
                  </RequireAdmin>
                }
              />
              {/* 인트라넷 안에서 연 관리 페이지: 같은 화면이지만 경로가 /intranet 아래라 헤더가 인트라넷 모드를 유지한다 */}
              <Route path="/admin/departments" element={<RequireAdmin><DepartmentAdminPage /></RequireAdmin>} />
              <Route path="/admin/holidays" element={<RequireAdmin><HolidayAdminPage /></RequireAdmin>} />
              <Route path="/admin/payments" element={<RequireAdmin><PaymentAdminPage /></RequireAdmin>} />
              <Route path="/admin/stats" element={<RequireAdmin><StatsAdminPage /></RequireAdmin>} />
              <Route path="/admin/payments/:id" element={<RequireAdmin><PaymentReceiptPage admin /></RequireAdmin>} />
              {/* 채용 관리·공고 관리·문제 관리: 인트라넷 "채용" 메뉴. 팀장은 자기 부서 직군, 관리자는 전부 (관리자 드롭다운에는 두지 않는다) */}
              <Route path="/intranet/careers" element={<RequireManager><CareerApplicationAdminPage /></RequireManager>} />
              <Route path="/intranet/careers/postings" element={<RequireManager><CareerPostingAdminPage /></RequireManager>} />
              <Route path="/intranet/careers/questions" element={<RequireManager><AptitudeQuestionAdminPage /></RequireManager>} />
              <Route path="/intranet/admin/users" element={<RequireAdmin><UserAdminPage /></RequireAdmin>} />
              <Route path="/intranet/admin/departments" element={<RequireAdmin><DepartmentAdminPage /></RequireAdmin>} />
              <Route path="/intranet/admin/holidays" element={<RequireAdmin><HolidayAdminPage /></RequireAdmin>} />
              <Route path="/intranet/admin/inquiries" element={<RequireEmployee><InquiryAdminListPage /></RequireEmployee>} />
              <Route path="/intranet/admin/chat-questions" element={<RequireAdmin><ChatQuestionAdminPage /></RequireAdmin>} />
              <Route path="/intranet/admin/payments" element={<RequireAdmin><PaymentAdminPage /></RequireAdmin>} />
              <Route path="/intranet/admin/stats" element={<RequireAdmin><StatsAdminPage /></RequireAdmin>} />
              <Route path="/intranet/admin/payments/:id" element={<RequireAdmin><PaymentReceiptPage admin /></RequireAdmin>} />
              {/* 위 어느 경로에도 안 맞으면 404 (인트라넷 경로면 인트라넷 헤더 유지) */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
          </RouteErrorBoundary>
          </div>
          <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
