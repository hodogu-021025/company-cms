import { useEffect, useState, type CSSProperties } from "react";
import { ApiError } from "../../api/client";
import { formatWon } from "../../api/billing";
import { fetchDashboardStats, type DailyCount, type DashboardStats } from "../../api/stats";
import { ErrorRetry } from "../../components/ErrorRetry";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { panelCardStyle } from "../../styles/shared";

const PLAN_LABELS: Record<string, string> = { LITE: "Lite", PRO: "Pro", SUPER: "Super" };

// 화면 경로를 사람이 읽는 이름으로 (모르는 경로는 그대로)
const PAGE_NAMES: Record<string, string> = {
  "/": "홈",
  "/features": "기능",
  "/about": "소개",
  "/about/location": "오시는 길",
  "/pricing": "요금제",
  "/pricing/checkout": "결제하기",
  "/careers": "채용",
  "/inquiries": "문의",
  "/inquiries/new": "문의 작성",
  "/login": "로그인",
  "/signup": "회원가입",
  "/mypage": "마이페이지",
};

// 관리자 통계: 최근 30일 방문자·문의·가입·순매출 추이와 요약, 많이 본 화면.
// 방문자는 공개 화면을 열 때 보내는 방문 신호로 센다 (직원 업무 화면은 빼고, IP 뒷자리를 가린 고유 수)
export function StatsAdminPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    fetchDashboardStats()
      .then((result) => !cancelled && setStats(result))
      .catch((err) => !cancelled && setError(err instanceof ApiError && err.message ? err.message : "통계를 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 16px" }}>
        <h1 style={{ margin: "0 0 8px", color: "var(--color-text)" }}>통계</h1>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
          최근 30일{stats ? ` (${stats.from} ~ ${stats.to})` : ""} 기준입니다. 방문자는 공개 화면을 연 사람 수(같은 대역 IP 는 한 명)이고, 직원 업무 화면은 세지 않습니다.
        </p>

        {error ? (
          <ErrorRetry message={error} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : stats === null ? (
          <LogoLoader style={{ padding: "40px 0" }} />
        ) : (
          <>
            <div aria-label="요약" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 16 }}>
              <SummaryCard label="오늘 방문자" value={`${stats.summary.todayVisitors.toLocaleString("ko-KR")}명`} />
              <SummaryCard label="30일 방문자" value={`${stats.summary.visitors.toLocaleString("ko-KR")}명`} sub={`페이지 열람 ${stats.summary.pageViews.toLocaleString("ko-KR")}회`} />
              <SummaryCard label="30일 문의" value={`${stats.summary.inquiries.toLocaleString("ko-KR")}건`} />
              <SummaryCard label="30일 가입" value={`${stats.summary.signups.toLocaleString("ko-KR")}명`} sub={`전체 계정 ${stats.summary.totalUsers.toLocaleString("ko-KR")}개`} />
              <SummaryCard label="30일 순매출" value={formatWon(stats.summary.revenue)} sub="모의 결제 · 결제 - 환불" />
              <SummaryCard label="구독 중" value={`${Object.values(stats.summary.subscriptions).reduce((a, b) => a + b, 0)}명`} sub={subscriptionText(stats.summary.subscriptions)} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
              <ChartCard title="방문자" data={stats.dailyVisitors} color="var(--color-primary)" unit="명" />
              <ChartCard title="문의 접수" data={stats.dailyInquiries} color="var(--color-warning)" unit="건" />
              <ChartCard title="가입" data={stats.dailySignups} color="var(--color-success)" unit="명" />
              <ChartCard title="순매출" data={stats.dailyRevenue} color="var(--color-accent)" money />
            </div>

            <section aria-label="많이 본 화면" style={{ ...panelCardStyle, padding: 20, marginTop: 16 }}>
              <h2 style={chartTitleStyle}>많이 본 화면</h2>
              {stats.topPages.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-muted)" }}>아직 방문 기록이 없습니다.</p>
              ) : (
                <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
                  {stats.topPages.map((page) => (
                    <li key={page.path} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
                      <span style={{ width: 120, flexShrink: 0, color: "var(--color-text)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={page.path}>
                        {PAGE_NAMES[page.path] ?? page.path}
                      </span>
                      <span style={{ flex: 1, height: 8, borderRadius: 999, backgroundColor: "var(--color-button-bg)", overflow: "hidden" }}>
                        <span style={{ display: "block", height: "100%", width: `${(page.count / stats.topPages[0].count) * 100}%`, backgroundColor: "var(--color-primary)", borderRadius: 999 }} />
                      </span>
                      <span style={{ width: 56, textAlign: "right", color: "var(--color-text-muted)", fontVariantNumeric: "tabular-nums" }}>{page.count.toLocaleString("ko-KR")}회</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function subscriptionText(subscriptions: Record<string, number>): string {
  const parts = Object.entries(subscriptions).map(([plan, count]) => `${PLAN_LABELS[plan] ?? plan} ${count}`);
  return parts.length > 0 ? parts.join(" · ") : "구독 없음";
}

function SummaryCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ ...panelCardStyle, padding: 16 }}>
      <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: "var(--color-text)", margin: "4px 0 2px", whiteSpace: "nowrap" }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{sub}</div>}
    </div>
  );
}

// 30일 막대그래프. 막대마다 날짜·값을 title 로 보여 주고, 낭독기에는 합계·최대값을 읽어 준다
function ChartCard({ title, data, color, unit = "", money = false }: { title: string; data: DailyCount[]; color: string; unit?: string; money?: boolean }) {
  const format = (n: number) => (money ? formatWon(n) : `${n.toLocaleString("ko-KR")}${unit}`);
  const max = Math.max(0, ...data.map((d) => d.count));
  const total = data.reduce((sum, d) => sum + d.count, 0);
  return (
    <section aria-label={`${title} 추이`} style={{ ...panelCardStyle, padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <h2 style={chartTitleStyle}>{title}</h2>
        <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>합계 {format(total)}</span>
      </div>
      <div role="img" aria-label={`최근 30일 ${title}: 합계 ${format(total)}, 하루 최대 ${format(max)}`} style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 120, marginTop: 8 }}>
        {data.map((d) => {
          const height = max > 0 ? Math.max(0, d.count) / max : 0;
          return (
            <span key={d.date} title={`${d.date} · ${format(d.count)}`} style={{ flex: 1, height: "100%", display: "flex", alignItems: "flex-end" }}>
              <span style={{ width: "100%", height: `${height * 100}%`, minHeight: d.count > 0 ? 2 : 0, backgroundColor: color, borderRadius: "3px 3px 0 0", opacity: 0.85 }} />
            </span>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11, color: "var(--color-text-muted)" }}>
        <span>{data[0]?.date.slice(5).replace("-", ".")}</span>
        <span>{data[data.length - 1]?.date.slice(5).replace("-", ".")}</span>
      </div>
    </section>
  );
}

const chartTitleStyle: CSSProperties = { margin: 0, fontSize: 15, color: "var(--color-text)" };
