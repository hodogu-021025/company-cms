import { lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAdmin } from "./auth/RequireAdmin";
import { RequireAuth } from "./auth/RequireAuth";
import { HomePage } from "./pages/HomePage";
import { ThemeProvider } from "./theme/ThemeProvider";

import { LogoLoader } from "./components/LogoLoader";
import { InquiryFloatingButton } from "./components/InquiryFloatingButton";
import { AiChatWidget } from "./components/AiChatWidget";
import { CustomCursor } from "./components/CustomCursor";
import { Footer } from "./components/Footer";
// 첫 화면(HomePage)만 메인 번들에 두고 나머지 페이지는 라우트에 처음 진입할 때 내려받는다.
// 페이지 파일들이 named export라 React.lazy가 요구하는 default export 형태로 감싼다.
function lazyPage<T extends Record<string, ComponentType<object>>>(
  loader: () => Promise<T>,
  name: keyof T,
) {
  return lazy(() => loader().then((module) => ({ default: module[name] })));
}

const PostListPage = lazyPage(() => import("./pages/PostListPage"), "PostListPage");
const MyPostsPage = lazyPage(() => import("./pages/MyPostsPage"), "MyPostsPage");
const PostWritePage = lazyPage(() => import("./pages/PostWritePage"), "PostWritePage");
const PostDetailPage = lazyPage(() => import("./pages/PostDetailPage"), "PostDetailPage");
const LoginPage = lazyPage(() => import("./pages/LoginPage"), "LoginPage");
const SignupPage = lazyPage(() => import("./pages/SignupPage"), "SignupPage");
const AboutPage = lazyPage(() => import("./pages/AboutPage"), "AboutPage");
const LocationPage = lazyPage(() => import("./pages/LocationPage"), "LocationPage");
const FeaturesPage = lazyPage(() => import("./pages/FeaturesPage"), "FeaturesPage");
const PricingPage = lazyPage(() => import("./pages/PricingPage"), "PricingPage");
const NoticesPage = lazyPage(() => import("./pages/NoticesPage"), "NoticesPage");
const InquiryMainPage = lazyPage(() => import("./pages/InquiryMainPage"), "InquiryMainPage");
const InquiryFormPage = lazyPage(() => import("./pages/InquiryFormPage"), "InquiryFormPage");
const InquiryHistoryPage = lazyPage(() => import("./pages/InquiryHistoryPage"), "InquiryHistoryPage");
const InquiryListPage = lazyPage(() => import("./pages/InquiryListPage"), "InquiryListPage");
const InquiryEditPage = lazyPage(() => import("./pages/InquiryEditPage"), "InquiryEditPage");
const InquiryDetailPage = lazyPage(() => import("./pages/InquiryDetailPage"), "InquiryDetailPage");
const InquiryAdminListPage = lazyPage(() => import("./pages/admin/InquiryAdminListPage"), "InquiryAdminListPage");
const MyPage = lazyPage(() => import("./pages/MyPage"), "MyPage");
const UserAdminPage = lazyPage(() => import("./pages/admin/UserAdminPage"), "UserAdminPage");
const CareersPage = lazyPage(() => import("./pages/CareersPage"), "CareersPage");
const CareerApplyPage = lazyPage(() => import("./pages/CareerApplyPage"), "CareerApplyPage");
const ChatQuestionAdminPage = lazyPage(() => import("./pages/admin/ChatQuestionAdminPage"), "ChatQuestionAdminPage");

function authed(page: ReactNode) {
  return <RequireAuth>{page}</RequireAuth>;
}

function App() {
  return (
    <ThemeProvider>
      {/* 로고 모양 커스텀 커서 (마우스 기기에서만) */}
      <CustomCursor />
      <AuthProvider>
        <BrowserRouter>
          {/* 오른쪽 위 고정 버튼들(위: 문의/답변 알림, 아래: STAR AI 채팅): 모든 페이지에서 보인다.
              마이페이지는 헤더의 사용자 아이콘으로 간다. */}
          <InquiryFloatingButton />
          <AiChatWidget />
          {/* 내용이 짧은 페이지에서도 푸터가 화면 바닥에 붙도록 본문을 flex: 1 로 늘린다 */}
          <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
          <div style={{ flex: 1 }}>
          <Suspense fallback={<LogoLoader style={{ padding: "80px 0" }} />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/board" element={<PostListPage />} />
              <Route path="/board/my" element={authed(<MyPostsPage />)} />
              <Route path="/mypage" element={authed(<MyPage />)} />
              <Route path="/board/new" element={authed(<PostWritePage />)} />
              <Route path="/board/:id" element={<PostDetailPage />} />
              <Route path="/board/:id/edit" element={authed(<PostWritePage />)} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/about/location" element={<LocationPage />} />
              <Route path="/features" element={<FeaturesPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/notices" element={<NoticesPage />} />
              <Route path="/careers" element={<CareersPage />} />
              <Route path="/careers/apply" element={<CareerApplyPage />} />
              <Route path="/inquiries" element={<InquiryMainPage />} />
              <Route path="/inquiries/new" element={authed(<InquiryFormPage />)} />
              <Route path="/inquiries/history" element={<InquiryHistoryPage />} />
              <Route path="/inquiries/list" element={<InquiryListPage />} />
              <Route path="/inquiries/:id/edit" element={authed(<InquiryEditPage />)} />
              <Route path="/inquiries/:id" element={<InquiryDetailPage />} />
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
                  <RequireAdmin>
                    <InquiryAdminListPage />
                  </RequireAdmin>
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
            </Routes>
          </Suspense>
          </div>
          <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
