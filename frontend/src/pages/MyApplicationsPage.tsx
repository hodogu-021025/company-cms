import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { APPLICATION_STATUS_COLOR, APPLICATION_STATUS_LABEL, fetchMyApplications, type MyApplication } from "../api/careers";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { formatDate } from "../lib/format";
import { linkCardStyle } from "../styles/shared";

// 지원현황(/careers/applications): 로그인한 회원이 낸 채용 지원서와 진행 상태. 문의 목록(InquiryHistoryPage)과 같은 얼개
export function MyApplicationsPage() {
  const { loading: authLoading, user } = useAuth();
  const [applications, setApplications] = useState<MyApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;
    fetchMyApplications()
      .then((list) => !cancelled && setApplications(list))
      .catch(() => !cancelled && setError("지원 내역을 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px", minHeight: "calc(100vh - 73px)" }}>
        <h1 style={{ margin: "0 0 8px", color: "var(--color-text)" }}>지원현황</h1>
        <p style={{ margin: "0 0 24px", fontSize: 14, color: "var(--color-text-muted)" }}>
          로그인한 계정으로 접수한 채용 지원서와 진행 상태입니다. 결과는 이메일로도 안내드립니다.
        </p>

        {!authLoading && !user && (
          <div style={emptyBoxStyle}>
            <p style={{ margin: "0 0 16px" }}>로그인 후 이용할 수 있습니다.</p>
            <Link to="/login" style={linkStyle}>
              로그인하러 가기
            </Link>
          </div>
        )}

        {user && (
          <>
            {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
            {applications === null && !error && <LogoLoader />}

            {applications !== null && applications.length === 0 && (
              <div style={emptyBoxStyle}>
                <p style={{ margin: "0 0 16px" }}>접수한 지원서가 없습니다.</p>
                <Link to="/careers" style={linkStyle}>
                  채용공고 보기
                </Link>
              </div>
            )}

            {applications !== null && applications.length > 0 && (
              <ul aria-label="내 지원서" style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                {applications.map((application) => (
                  <li key={application.id}>
                    {/* 적성검사 전이면 검사 화면으로, 그 밖에는 공고 상세로 이어진다 (공고가 내려갔으면 "없는 공고" 안내가 뜬다) */}
                    <Link
                      to={application.status === "TEST_PENDING" ? `/careers/applications/${application.id}/test` : `/careers/${application.postingGroup}/${application.postingId}`}
                      style={linkCardStyle}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--color-button-bg)")}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "var(--color-surface)")}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <strong style={{ fontSize: 15, color: "var(--color-text)", wordBreak: "keep-all" }}>{application.postingTitle}</strong>
                        <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", color: APPLICATION_STATUS_COLOR[application.status] }}>
                          {APPLICATION_STATUS_LABEL[application.status]}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 8 }}>
                        {formatDate(application.createdAt)} 제출 · 이력서: {application.originalFilename}
                      </div>
                      {application.status === "TEST_PENDING" && (
                        <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: "var(--color-primary)" }}>
                          적성검사를 통과해야 최종 제출됩니다{application.postingDeadline ? ` (기한 ${application.postingDeadline.replaceAll("-", ".")})` : ""} · 응시하기 ›
                        </div>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const emptyBoxStyle = {
  padding: "48px 24px",
  textAlign: "center",
  color: "var(--color-text-muted)",
  border: "1px dashed var(--color-border)",
  borderRadius: 12,
} as const;

const linkStyle = { color: "var(--color-primary)", fontWeight: 600, textDecoration: "none" } as const;
