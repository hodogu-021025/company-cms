import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { APPLICATION_STATUS_COLOR, APPLICATION_STATUS_LABEL, fetchMyApplications, type MyApplication } from "../api/careers";
import { useAuth } from "../auth/AuthContext";
import { ErrorRetry } from "../components/ErrorRetry";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { SelectMenu } from "../components/SelectMenu";
import { formatDate } from "../lib/format";
import { linkCardStyle } from "../styles/shared";

// 지원현황(/careers/applications): 로그인한 회원이 낸 채용 지원서와 진행 상태. 문의 목록(InquiryHistoryPage)과 같은 얼개
export function MyApplicationsPage() {
  const { loading: authLoading, user } = useAuth();
  const [applications, setApplications] = useState<MyApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sort, setSort] = useState<SortKey>("newest");
  const sorted = useMemo(() => (applications === null ? [] : sortApplications(applications, sort)), [applications, sort]);

  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;
    setError(null);
    fetchMyApplications()
      .then((list) => !cancelled && setApplications(list))
      .catch(() => !cancelled && setError("지원 내역을 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, attempt]);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px", minHeight: "calc(100vh - 73px)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 24, flexWrap: "wrap" }}>
          <h1 style={{ margin: 0, color: "var(--color-text)" }}>지원현황</h1>
          {/* 정렬: 최신순이 기본. 목록이 있을 때만 보인다 */}
          {applications !== null && applications.length > 0 && (
            <SelectMenu ariaLabel="정렬" value={sort} onChange={setSort} minWidth={130} options={SORT_OPTIONS} />
          )}
        </div>

        {!authLoading && !user && (
          <div style={emptyBoxStyle}>
            <p style={{ margin: "0 0 16px" }}>로그인 후 이용할 수 있습니다.</p>
            {/* 로그인하면 이 화면으로 돌아온다 */}
            <Link to="/login" state={{ from: "/careers/applications" }} style={linkStyle}>
              로그인하러 가기
            </Link>
          </div>
        )}

        {user && (
          <>
            {error && <ErrorRetry message={error} onRetry={() => setAttempt((n) => n + 1)} />}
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
                {sorted.map((application) => (
                  <li key={application.id}>
                    {/* 적성검사 중이거나 검사에서 떨어졌으면 검사 화면(이어 풀기·불합격 사유)으로, 그 밖에는 공고 상세로 이어진다
                        (공고가 내려갔으면 "없는 공고" 안내가 뜬다) */}
                    <Link
                      to={application.status === "TEST_IN_PROGRESS" || application.status === "TEST_FAILED" ? `/careers/applications/${application.id}/test` : `/careers/${application.postingGroup}/${application.postingId}`}
                      style={linkCardStyle}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--color-button-bg)")}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "var(--color-surface)")}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <strong style={{ fontSize: 15, color: "var(--color-text)", wordBreak: "keep-all" }}>{application.postingTitle}</strong>
                        <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", color: APPLICATION_STATUS_COLOR[application.status] }}>
                          {/* 접수된 지원서는 결과 안내 메일이 가기 전까지 "검토 중"이다 (합격·불합격은 메일과 함께 보인다) */}
                          {application.status === "RECEIVED" ? "검토 중" : APPLICATION_STATUS_LABEL[application.status]}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 8 }}>
                        {formatDate(application.createdAt)} 제출 · 이력서: {application.originalFilename}
                      </div>
                      {application.status === "TEST_IN_PROGRESS" && (
                        <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: "var(--color-primary)" }}>
                          적성검사 진행 중 · 검사 화면으로 ›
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

// 정렬 기준. 상태순은 진행 순서(검사 중 → 접수 → 합격 → 불합격 → 검사 불합격)
type SortKey = "newest" | "oldest" | "status";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "newest", label: "최신순" },
  { value: "oldest", label: "오래된순" },
  { value: "status", label: "상태순" },
];

const STATUS_ORDER: Record<MyApplication["status"], number> = { TEST_IN_PROGRESS: 0, RECEIVED: 1, ACCEPTED: 2, REJECTED: 3, TEST_FAILED: 4 };

function sortApplications(list: MyApplication[], sort: SortKey): MyApplication[] {
  const byNewest = (a: MyApplication, b: MyApplication) => b.createdAt.localeCompare(a.createdAt);
  const copy = [...list];
  switch (sort) {
    case "oldest":
      return copy.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    case "status":
      return copy.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || byNewest(a, b));
    default:
      return copy.sort(byNewest);
  }
}
