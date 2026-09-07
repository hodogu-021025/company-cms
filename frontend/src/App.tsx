import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { InquiryFormPage } from "./pages/InquiryFormPage";
import { LoginPage } from "./pages/LoginPage";
import { PostListPage } from "./pages/PostListPage";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<PostListPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/inquiries/new" element={<InquiryFormPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
