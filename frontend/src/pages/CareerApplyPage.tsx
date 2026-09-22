import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { CareerApplyForm } from "../components/CareerApplyForm";
import { Header } from "../components/Header";
import { careerPostingById, isPostingClosed } from "../data/careerPostings";

// 지원 페이지(/careers/:group/:id/apply). RequireAuth 안에 있어 로그인 사용자가 항상 있다.
// 공고 상세의 "지원하기"로 들어오며, 지원자 정보는 계정에서 채운다
export function CareerApplyPage() {
  const { group, id } = useParams();
  const { user } = useAuth();
  const posting = careerPostingById(group, id);

  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div className="page-fade-up" style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px", minHeight: "calc(100vh - 73px)" }}>
        {posting === null ? (
          <>
            <Link to="/careers" style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
              ‹ 채용공고
            </Link>
            <p style={{ margin: "16px 0 0", fontSize: 15, color: "var(--color-text-muted)" }}>없는 공고입니다.</p>
          </>
        ) : isPostingClosed(posting) ? (
          <>
            <Link to={`/careers/${posting.group}/${posting.id}`} style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
              ‹ {posting.title}
            </Link>
            <p style={{ margin: "16px 0 0", fontSize: 15, color: "var(--color-text-muted)" }}>접수가 마감된 공고입니다.</p>
          </>
        ) : (
          user && <CareerApplyForm posting={posting} applicant={{ name: user.fullName, email: user.email, phone: user.phoneNumber ?? "" }} />
        )}
      </div>
    </div>
  );
}
