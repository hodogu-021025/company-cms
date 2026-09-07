import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { RequireAdmin } from "./auth/RequireAdmin";
import { AboutPage } from "./pages/AboutPage";
import { InquiryFormPage } from "./pages/InquiryFormPage";
import { LoginPage } from "./pages/LoginPage";
import { NoticesPage } from "./pages/NoticesPage";
import { PostListPage } from "./pages/PostListPage";
import { InquiryAdminListPage } from "./pages/admin/InquiryAdminListPage";
import { ThemeProvider } from "./theme/ThemeContext";

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<PostListPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/notices" element={<NoticesPage />} />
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
