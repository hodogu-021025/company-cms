import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAdmin } from "./auth/RequireAdmin";
import { RequireAuth } from "./auth/RequireAuth";
import { AboutPage } from "./pages/AboutPage";
import { FeaturesPage } from "./pages/FeaturesPage";
import { HomePage } from "./pages/HomePage";
import { InquiryDetailPage } from "./pages/InquiryDetailPage";
import { InquiryEditPage } from "./pages/InquiryEditPage";
import { InquiryFormPage } from "./pages/InquiryFormPage";
import { InquiryHistoryPage } from "./pages/InquiryHistoryPage";
import { InquiryListPage } from "./pages/InquiryListPage";
import { InquiryMainPage } from "./pages/InquiryMainPage";
import { LocationPage } from "./pages/LocationPage";
import { LoginPage } from "./pages/LoginPage";
import { MyPostsPage } from "./pages/MyPostsPage";
import { NoticesPage } from "./pages/NoticesPage";
import { PostDetailPage } from "./pages/PostDetailPage";
import { PostListPage } from "./pages/PostListPage";
import { PostWritePage } from "./pages/PostWritePage";
import { PricingPage } from "./pages/PricingPage";
import { SignupPage } from "./pages/SignupPage";
import { InquiryAdminListPage } from "./pages/admin/InquiryAdminListPage";
import { ThemeProvider } from "./theme/ThemeProvider";

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/board" element={<PostListPage />} />
            <Route
              path="/board/my"
              element={
                <RequireAuth>
                  <MyPostsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/board/new"
              element={
                <RequireAuth>
                  <PostWritePage />
                </RequireAuth>
              }
            />
            <Route path="/board/:id" element={<PostDetailPage />} />
            <Route
              path="/board/:id/edit"
              element={
                <RequireAuth>
                  <PostWritePage />
                </RequireAuth>
              }
            />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/about/location" element={<LocationPage />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/notices" element={<NoticesPage />} />
            <Route path="/inquiries" element={<InquiryMainPage />} />
            <Route
              path="/inquiries/new"
              element={
                <RequireAuth>
                  <InquiryFormPage />
                </RequireAuth>
              }
            />
            <Route path="/inquiries/history" element={<InquiryHistoryPage />} />
            <Route path="/inquiries/list" element={<InquiryListPage />} />
            <Route
              path="/inquiries/:id/edit"
              element={
                <RequireAuth>
                  <InquiryEditPage />
                </RequireAuth>
              }
            />
            <Route path="/inquiries/:id" element={<InquiryDetailPage />} />
            <Route
              path="/admin/inquiries"
              element={
                <RequireAdmin>
                  <InquiryAdminListPage />
                </RequireAdmin>
              }
            />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
