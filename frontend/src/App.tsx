import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { RequireAdmin } from "./auth/RequireAdmin";
import { RequireAuth } from "./auth/RequireAuth";
import { AboutPage } from "./pages/AboutPage";
import { HomePage } from "./pages/HomePage";
import { InquiryFormPage } from "./pages/InquiryFormPage";
import { InquiryMainPage } from "./pages/InquiryMainPage";
import { LoginPage } from "./pages/LoginPage";
import { MyPostsPage } from "./pages/MyPostsPage";
import { NoticesPage } from "./pages/NoticesPage";
import { PostDetailPage } from "./pages/PostDetailPage";
import { PostListPage } from "./pages/PostListPage";
import { PostWritePage } from "./pages/PostWritePage";
import { InquiryAdminListPage } from "./pages/admin/InquiryAdminListPage";
import { ThemeProvider } from "./theme/ThemeContext";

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
            <Route path="/about" element={<AboutPage />} />
            <Route path="/notices" element={<NoticesPage />} />
            <Route path="/inquiries" element={<InquiryMainPage />} />
            <Route path="/inquiries/new" element={<InquiryFormPage />} />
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
