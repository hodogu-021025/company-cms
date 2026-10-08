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

// 요약 카드와 그래프가 같은 색을 써서 어느 카드가 어느 그래프인지 바로 이어 보이게 한다
const COLORS = {
  visitors: "var(--color-primary)",
  inquiries: "var(--color-warning)",
  signups: "var(--color-success)",
  revenue: "var(--color-accent)",
  neutral: "var(--color-text-muted)",
};

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

// "2026-10-08" → "10.08 (목)"
function dayLabel(date: string, withWeekday = false): string {
  const label = date.slice(5).replace("-", ".");
  if (!withWeekday) return label;
  const [y, m, d] = date.split("-").map(Number);
  return `${label} (${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`;
}

function count(n: number, unit: string): string {
  return `${n.toLocaleString("ko-KR")}${unit}`;
}

// 마지막 n일 합계
function lastDays(data: DailyCount[], n: number): number {
  return data.slice(-n).reduce((sum, d) => sum + d.count, 0);
}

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

  const yesterdayVisitors = stats && stats.dailyVisitors.length >= 2 ? stats.dailyVisitors[stats.dailyVisitors.length - 2].count : null;
  const subscribers = stats ? Object.values(stats.summary.subscriptions).reduce((a, b) => a + b, 0) : 0;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 16px" }}>
        <h1 style={{ margin: "0 0 8px", color: "var(--color-text)" }}>통계</h1>
        <p style={{ margin: "0 0 24px", fontSize: 14, lineHeight: 1.6, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
          최근 30일{stats ? ` (${stats.from.replaceAll("-", ".")} ~ ${stats.to.replaceAll("-", ".")})` : ""} 기준입니다. 방문자는 공개 화면을 연 사람 수(같은 대역 IP 는 한 명)이고, 직원 업무 화면은 세지 않습니다.
        </p>

        {error ? (
          <ErrorRetry message={error} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : stats === null ? (
          <LogoLoader style={{ padding: "40px 0" }} />
        ) : (
          <>
            {/* 넓은 화면 3칸 × 2줄, 그보다 좁으면 2칸 × 3줄 (responsive.css .stats-summary-grid. 예전에는 4칸 + 2칸으로 아랫줄이 비었다) */}
            <div aria-label="요약" className="stats-summary-grid" style={{ marginBottom: 24 }}>
              <SummaryCard
                color={COLORS.visitors}
                label="오늘 방문자"
                value={count(stats.summary.todayVisitors, "명")}
                sub={yesterdayVisitors === null ? "어제 기록 없음" : `어제 ${count(yesterdayVisitors, "명")}`}
              />
              <SummaryCard
                color={COLORS.visitors}
                label="30일 방문자"
                value={count(stats.summary.visitors, "명")}
                sub={`페이지 열람 ${count(stats.summary.pageViews, "회")} · 중복 제외`}
              />
              <SummaryCard color={COLORS.inquiries} label="30일 문의" value={count(stats.summary.inquiries, "건")} sub={`최근 7일 ${count(lastDays(stats.dailyInquiries, 7), "건")}`} />
              <SummaryCard color={COLORS.signups} label="30일 가입" value={count(stats.summary.signups, "명")} sub={`전체 계정 ${count(stats.summary.totalUsers, "개")}`} />
              <SummaryCard color={COLORS.revenue} label="30일 순매출" value={formatWon(stats.summary.revenue)} sub="모의 결제 · 결제 - 환불" />
              <SummaryCard color={COLORS.neutral} label="구독 중" value={count(subscribers, "명")} sub={subscriptionText(stats.summary.subscriptions)} />
            </div>

            <h2 style={sectionTitleStyle}>최근 30일 추이</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: 16 }}>
              <ChartCard
                title="방문자"
                data={stats.dailyVisitors}
                color={COLORS.visitors}
                unit="명"
                note="합계는 날마다 센 방문자를 더한 값이라, 같은 사람이 여러 날 오면 위의 30일 방문자(중복 제외)보다 큽니다."
              />
              <ChartCard title="문의 접수" data={stats.dailyInquiries} color={COLORS.inquiries} unit="건" />
              <ChartCard title="가입" data={stats.dailySignups} color={COLORS.signups} unit="명" />
              <ChartCard title="순매출" data={stats.dailyRevenue} color={COLORS.revenue} money />
            </div>

            <section aria-label="많이 본 화면" style={{ ...panelCardStyle, padding: 20, marginTop: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 14 }}>
                <h2 style={chartTitleStyle}>많이 본 화면</h2>
                <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>페이지 열람 수 · 30일</span>
              </div>
              {stats.topPages.length === 0 ? (
                <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>아직 방문 기록이 없습니다.</p>
              ) : (
                <TopPages pages={stats.topPages} />
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function subscriptionText(subscriptions: Record<string, number>): string {
  const parts = Object.entries(subscriptions).map(([plan, n]) => `${PLAN_LABELS[plan] ?? plan} ${n}`);
  return parts.length > 0 ? parts.join(" · ") : "구독 없음";
}

function SummaryCard({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <div style={{ ...panelCardStyle, padding: "14px 16px", borderLeft: `4px solid ${color}`, minWidth: 0 }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text-muted)" }}>{label}</div>
      <div style={{ fontSize: "clamp(20px, 5vw, 26px)", fontWeight: 800, color: "var(--color-text)", margin: "6px 0 4px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{value}</div>
      <div style={{ fontSize: 12, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{sub}</div>
    </div>
  );
}

// 눈금 최댓값: 10 이하는 짝수로 올려 가운데 눈금도 정수가 되게 하고(6 → 6, 7 → 8), 그보다 크면 1·2·5·10 단위로 올린다
function niceMax(max: number): number {
  if (max <= 0) return 1;
  if (max <= 2) return max;
  if (max <= 10) return max % 2 === 0 ? max : max + 1;
  const power = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 5, 10].find((m) => m * power >= max) ?? 10;
  return step * power;
}

// 30일 막대그래프: 왼쪽 눈금(0·절반·최대)과 가로 보조선, 아래 날짜(일주일 간격), 오늘 막대는 진하게.
// 막대에 커서를 올리면 그날 날짜·값을 띄운다. 낭독기에는 합계·최대값을 읽어 준다
function ChartCard({ title, data, color, unit = "", money = false, note }: { title: string; data: DailyCount[]; color: string; unit?: string; money?: boolean; note?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const format = (n: number) => (money ? formatWon(n) : `${n.toLocaleString("ko-KR")}${unit}`);
  // 눈금에는 단위를 짧게 (금액은 만 원 단위로 줄인다)
  const tick = (n: number) => (money ? (n >= 10_000 ? `${(n / 10_000).toLocaleString("ko-KR")}만` : n.toLocaleString("ko-KR")) : n.toLocaleString("ko-KR"));
  const max = Math.max(0, ...data.map((d) => d.count));
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const top = niceMax(max);
  const empty = data.every((d) => d.count === 0);
  // 날짜는 일주일 간격으로 (마지막 날은 항상)
  const tickIndexes = data.map((_, i) => i).filter((i) => (data.length - 1 - i) % 7 === 0);
  const hovered = hover === null ? null : data[hover];

  return (
    <section aria-label={`${title} 추이`} style={{ ...panelCardStyle, padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <h3 style={{ ...chartTitleStyle, display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
          {title}
        </h3>
        <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>
          합계 <strong style={{ color: "var(--color-text)" }}>{format(total)}</strong> · 하루 최대 <strong style={{ color: "var(--color-text)" }}>{format(max)}</strong>
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 8, marginTop: 14 }}>
        {/* 왼쪽 눈금 */}
        <div aria-hidden="true" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: 140, fontSize: 11, color: "var(--color-text-muted)", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
          {/* 기록이 없으면 0 만 둔다 */}
          <span style={{ transform: "translateY(-50%)" }}>{empty ? "" : tick(top)}</span>
          <span>{!empty && top >= 2 ? tick(Math.round(top / 2)) : ""}</span>
          <span style={{ transform: "translateY(50%)" }}>0</span>
        </div>

        <div style={{ position: "relative" }}>
          {/* 보조선: 위·가운데는 점선, 바닥은 실선 */}
          <div aria-hidden="true" style={{ position: "absolute", inset: 0, height: 140, display: "flex", flexDirection: "column", justifyContent: "space-between", pointerEvents: "none" }}>
            <span style={{ borderTop: "1px dashed var(--color-border)" }} />
            <span style={{ borderTop: "1px dashed var(--color-border)" }} />
            <span style={{ borderTop: "1px solid var(--color-border)" }} />
          </div>

          <div
            role="img"
            aria-label={`최근 30일 ${title}: 합계 ${format(total)}, 하루 최대 ${format(max)}`}
            onMouseLeave={() => setHover(null)}
            style={{ position: "relative", display: "flex", alignItems: "flex-end", gap: 3, height: 140 }}
          >
            {data.map((d, i) => {
              const height = Math.max(0, d.count) / top;
              const isToday = i === data.length - 1;
              return (
                <span key={d.date} title={`${dayLabel(d.date, true)} · ${format(d.count)}`} onMouseEnter={() => setHover(i)} style={{ flex: 1, height: "100%", display: "flex", alignItems: "flex-end", cursor: "default" }}>
                  <span
                    style={{
                      width: "100%",
                      height: `${height * 100}%`,
                      minHeight: d.count > 0 ? 3 : 0,
                      backgroundColor: color,
                      borderRadius: "3px 3px 0 0",
                      opacity: hover === i || isToday ? 1 : hover === null ? 0.7 : 0.45,
                      transition: "opacity 0.15s",
                    }}
                  />
                </span>
              );
            })}
            {empty && (
              <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "var(--color-text-muted)" }}>
                이 기간에 기록이 없습니다
              </span>
            )}
          </div>

          {/* 커서를 올린 날의 값 (그래프 오른쪽 위) */}
          {hovered && (
            <div aria-hidden="true" style={tooltipStyle}>
              {dayLabel(hovered.date, true)} · <strong>{format(hovered.count)}</strong>
            </div>
          )}

          {/* 아래 날짜: 일주일 간격 */}
          <div aria-hidden="true" style={{ position: "relative", height: 18, marginTop: 6, fontSize: 11, color: "var(--color-text-muted)" }}>
            {tickIndexes.map((i) => {
              const left = data.length <= 1 ? 0 : (i / (data.length - 1)) * 100;
              const isLast = i === data.length - 1;
              return (
                <span
                  key={i}
                  style={{
                    position: "absolute",
                    left: `${left}%`,
                    transform: i === 0 ? "none" : isLast ? "translateX(-100%)" : "translateX(-50%)",
                    whiteSpace: "nowrap",
                    fontWeight: isLast ? 700 : 400,
                    color: isLast ? "var(--color-text)" : undefined,
                  }}
                >
                  {isLast ? "오늘" : dayLabel(data[i].date)}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {note && <p style={{ margin: "10px 0 0", fontSize: 12, lineHeight: 1.5, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{note}</p>}
    </section>
  );
}

// 많이 본 화면: 순위·이름·막대·열람 수·비율
function TopPages({ pages }: { pages: { path: string; count: number }[] }) {
  const total = pages.reduce((sum, p) => sum + p.count, 0);
  const top = pages[0].count;
  return (
    <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 10 }}>
      {pages.map((page, index) => (
        <li key={page.path} style={{ display: "grid", gridTemplateColumns: "24px minmax(80px, 140px) 1fr auto", alignItems: "center", gap: 10, fontSize: 14 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text-muted)", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{index + 1}</span>
          <span style={{ color: "var(--color-text)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={page.path}>
            {PAGE_NAMES[page.path] ?? page.path}
          </span>
          <span style={{ height: 10, borderRadius: 999, backgroundColor: "var(--color-button-bg)", overflow: "hidden" }}>
            <span style={{ display: "block", height: "100%", width: `${(page.count / top) * 100}%`, backgroundColor: COLORS.visitors, borderRadius: 999, opacity: index === 0 ? 1 : 0.7 }} />
          </span>
          <span style={{ minWidth: 92, textAlign: "right", color: "var(--color-text)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
            {page.count.toLocaleString("ko-KR")}회
            <span style={{ marginLeft: 6, fontSize: 12, color: "var(--color-text-muted)" }}>{total > 0 ? Math.round((page.count / total) * 100) : 0}%</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

const chartTitleStyle: CSSProperties = { margin: 0, fontSize: 16, color: "var(--color-text)" };
const sectionTitleStyle: CSSProperties = { margin: "0 0 12px", fontSize: 17, color: "var(--color-text)" };
const tooltipStyle: CSSProperties = {
  position: "absolute",
  top: -6,
  right: 0,
  padding: "4px 10px",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--color-text)",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  boxShadow: "0 4px 12px rgba(0, 0, 0, 0.08)",
  pointerEvents: "none",
  whiteSpace: "nowrap",
};
