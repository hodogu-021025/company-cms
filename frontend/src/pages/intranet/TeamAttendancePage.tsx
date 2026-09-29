import { useEffect, useState, type CSSProperties } from "react";
import { ApiError } from "../../api/client";
import {
  ATTENDANCE_STATUS_LABEL,
  OVERTIME_COLOR,
  TEAM_TODAY_LABEL,
  fetchTeamAttendance,
  fetchTeamMemberAttendance,
  type MonthlyAttendance,
  formatClock,
  formatMinutes,
  monthKey,
  type TeamAttendance,
  type TeamAttendanceMember,
  type TeamTodayState,
} from "../../api/attendance";
import { EmptyStateCard } from "../../components/EmptyStateCard";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { Pagination } from "../../components/Pagination";
import { SelectMenu } from "../../components/SelectMenu";
import { RecordsTable } from "../../components/intranet/AttendanceRecordsTable";
import { useHolidays } from "../../api/holidays";
import { panelCardStyle } from "../../styles/shared";
import { CorrectionApprovals } from "./CorrectionApprovals";

const PAGE_SIZE = 10;
const ALL = "";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

const STATE_COLOR: Record<TeamTodayState, string> = {
  OFF: "var(--color-text-muted)",
  LEAVE: "var(--color-text-muted)",
  BEFORE: "var(--color-text-muted)",
  WORKING: "var(--color-primary)",
  OVERTIME: OVERTIME_COLOR,
  DONE: "var(--color-text)",
};

// 오늘 요약에 세는 상태 (휴무는 사람마다 같으므로 세지 않는다)
const COUNTED_STATES: TeamTodayState[] = ["WORKING", "OVERTIME", "BEFORE", "DONE", "LEAVE"];

// 팀 근태: 팀장은 자기 부서, 관리자는 전체(부서로 거르기) 사람들의 오늘 출근 상태와 한 달 요약.
// 아래에는 결정할 근태 정정 요청이 있으면 함께 보인다
export function TeamAttendancePage() {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [department, setDepartment] = useState(ALL);
  const [data, setData] = useState<TeamAttendance | null>(null);
  // 부서 고르기는 달·부서를 바꿔 다시 읽는 동안에도 그대로 둔다
  const [departments, setDepartments] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  // 펼쳐 날짜별 기록을 보고 있는 사람
  const [expanded, setExpanded] = useState<number | null>(null);
  // 정정 요청을 승인하면 표를 다시 읽는다
  const [reloadKey, setReloadKey] = useState(0);
  const key = monthKey(month);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    fetchTeamAttendance(key, department || undefined)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        if (result.all) setDepartments(result.departments);
      })
      .catch((err) => !cancelled && setError(errorMessage(err, "팀 근태를 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [key, department, reloadKey]);

  // 달이나 부서를 바꾸면 표를 비우고(로딩) 첫 페이지부터
  function changeView(next: () => void) {
    setData(null);
    setPage(0);
    setExpanded(null);
    next();
  }
  function moveMonth(delta: number) {
    changeView(() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1)));
  }
  function goThisMonth() {
    const now = new Date();
    changeView(() => setMonth(new Date(now.getFullYear(), now.getMonth(), 1)));
  }

  const members = data?.members ?? [];
  const totalPages = Math.max(1, Math.ceil(members.length / PAGE_SIZE));
  const current = Math.min(page, totalPages - 1);
  const visible = members.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const counts = COUNTED_STATES.map((state) => [state, members.filter((m) => m.today.state === state).length] as const).filter(([, n]) => n > 0);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px" }}>
        <h1 style={{ margin: "0 0 16px", fontSize: 22, color: "var(--color-text)" }}>팀 근태</h1>
        {error && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}

        {/* 오늘: 상태별 인원 */}
        {data && members.length > 0 && (
          <div aria-label="오늘 현황" style={{ ...panelCardStyle, padding: "14px 20px", marginBottom: 16, display: "flex", gap: 28, flexWrap: "wrap", alignItems: "center" }}>
            <strong style={{ fontSize: 14, color: "var(--color-text)" }}>오늘</strong>
            {counts.length === 0 ? (
              <span style={{ fontSize: 14, color: "var(--color-text-muted)" }}>{TEAM_TODAY_LABEL.OFF}</span>
            ) : (
              counts.map(([state, n]) => (
                <span key={state} style={{ fontSize: 14, color: "var(--color-text-muted)" }}>
                  {TEAM_TODAY_LABEL[state]} <strong style={{ fontSize: 16, color: STATE_COLOR[state], fontVariantNumeric: "tabular-nums" }}>{n}</strong>명
                </span>
              ))
            )}
          </div>
        )}

        <div style={{ ...panelCardStyle, padding: 0, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "16px 20px", borderBottom: "1px solid var(--color-border)", flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: 17, color: "var(--color-text)" }}>
              {month.getFullYear()}년 {month.getMonth() + 1}월
            </h2>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              {departments && (
                <SelectMenu
                  value={department}
                  onChange={(d) => changeView(() => setDepartment(d))}
                  ariaLabel="부서"
                  minWidth={140}
                  options={[{ value: ALL, label: "전체 부서" }, ...departments.map((d) => ({ value: d, label: d }))]}
                />
              )}
              <button type="button" onClick={() => moveMonth(-1)} style={navButtonStyle} aria-label="이전 달">‹</button>
              <button type="button" onClick={goThisMonth} style={navButtonStyle}>이번 달</button>
              <button type="button" onClick={() => moveMonth(1)} style={navButtonStyle} aria-label="다음 달">›</button>
            </div>
          </div>
          {data === null ? (
            !error && <LogoLoader size={28} style={{ padding: "28px 0" }} />
          ) : members.length === 0 ? (
            <EmptyStateCard style={{ border: "none" }}>부서에 속한 직원이 없습니다.</EmptyStateCard>
          ) : (
            <div className="table-scroll-medium" style={{ paddingBottom: totalPages > 1 ? 16 : 0 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                <thead>
                  <tr style={{ color: "var(--color-text-muted)", fontSize: 13 }}>
                    {["이름", "오늘", "출근", "지각", "조퇴", "결근", "총 근무", "초과 근무"].map((h) => (
                      <th key={h} scope="col" style={thStyle}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((m) => (
                    <MemberRow
                      key={m.userId}
                      member={m}
                      showDepartment={data.all}
                      expanded={expanded === m.userId}
                      onToggle={() => setExpanded((cur) => (cur === m.userId ? null : m.userId))}
                      month={month}
                      today={data.today}
                    />
                  ))}
                </tbody>
              </table>
              {totalPages > 1 && (
                <div style={{ marginTop: 16 }}>
                  <Pagination
                    page={current}
                    totalPages={totalPages}
                    onChange={(p) => {
                      setPage(p);
                      setExpanded(null);
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <CorrectionApprovals onDecided={() => setReloadKey((k) => k + 1)} />
      </div>
    </div>
  );
}

// 한 사람의 줄. 누르면(또는 Enter) 아래에 그 사람의 그 달 날짜별 기록이 펼쳐진다
function MemberRow({
  member,
  showDepartment,
  expanded,
  onToggle,
  month,
  today: todayDate,
}: {
  member: TeamAttendanceMember;
  showDepartment: boolean;
  expanded: boolean;
  onToggle: () => void;
  month: Date;
  today: string;
}) {
  const { today, summary: s } = member;
  const warn = (n: number) => (n > 0 ? { color: "var(--color-danger)", fontWeight: 700 } : undefined);
  const late = today.status === "LATE" || today.status === "LATE_EARLY_LEAVE";
  return (
    <>
    <tr
      aria-label={member.name}
      aria-expanded={expanded}
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggle();
        }
      }}
      className="team-attendance-row"
      style={{ cursor: "pointer", backgroundColor: expanded ? "color-mix(in srgb, var(--color-primary) 6%, transparent)" : undefined }}
    >
      <td style={cellStyle}>
        <div style={{ fontWeight: 600, color: "var(--color-text)" }}>{member.name}</div>
        {showDepartment && member.department && <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 2 }}>{member.department}</div>}
      </td>
      <td style={cellStyle}>
        <div style={{ fontWeight: 600, color: STATE_COLOR[today.state] }}>{TEAM_TODAY_LABEL[today.state]}</div>
        {today.clockIn && (
          <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 2 }}>
            {formatClock(today.clockIn)}
            {today.clockOut && ` ~ ${formatClock(today.clockOut)}`}
            {late && <span style={{ color: "var(--color-danger)", fontWeight: 600 }}> · {ATTENDANCE_STATUS_LABEL.LATE}</span>}
          </div>
        )}
      </td>
      <td style={cellStyle}>{s.workedDays}일</td>
      <td style={{ ...cellStyle, ...warn(s.lateDays) }}>{s.lateDays}회</td>
      <td style={{ ...cellStyle, ...warn(s.earlyLeaveDays) }}>{s.earlyLeaveDays}회</td>
      <td style={{ ...cellStyle, ...warn(s.absentDays) }}>{s.absentDays}일</td>
      <td style={cellStyle}>{formatMinutes(s.totalWorkedMinutes)}</td>
      <td style={{ ...cellStyle, color: s.totalOvertimeMinutes > 0 ? OVERTIME_COLOR : undefined }}>{formatMinutes(s.totalOvertimeMinutes)}</td>
    </tr>
    {expanded && (
      <tr aria-label={`${member.name} 날짜별 기록`}>
        <td colSpan={8} style={{ padding: 0, borderBottom: "1px solid var(--color-border)", backgroundColor: "var(--color-bg)" }}>
          <MemberDetail userId={member.userId} month={month} today={todayDate} />
        </td>
      </tr>
    )}
    </>
  );
}

// 펼친 사람의 그 달 기록 (내 근태 화면과 같은 표, 정정 칸 없이)
function MemberDetail({ userId, month, today }: { userId: number; month: Date; today: string }) {
  const [monthly, setMonthly] = useState<MonthlyAttendance | null>(null);
  const [error, setError] = useState<string | null>(null);
  useHolidays([month.getFullYear()]);
  const key = monthKey(month);
  useEffect(() => {
    let cancelled = false;
    fetchTeamMemberAttendance(userId, key)
      .then((m) => !cancelled && setMonthly(m))
      .catch((err) => !cancelled && setError(errorMessage(err, "기록을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [userId, key]);
  if (error) return <p style={{ margin: 0, padding: 16, fontSize: 13, color: "var(--color-danger)" }}>{error}</p>;
  if (!monthly) return <LogoLoader size={24} style={{ padding: "20px 0" }} />;
  return (
    <div style={{ padding: "4px 0 12px" }}>
      <RecordsTable month={month} monthly={monthly} todayDate={today} />
    </div>
  );
}

const thStyle: CSSProperties = {
  textAlign: "left",
  fontWeight: 600,
  padding: "10px 16px",
  borderBottom: "1px solid var(--color-border)",
  backgroundColor: "var(--color-button-bg)",
  whiteSpace: "nowrap",
};

const cellStyle: CSSProperties = {
  padding: "12px 16px",
  borderBottom: "1px solid var(--color-border)",
  whiteSpace: "nowrap",
  fontVariantNumeric: "tabular-nums",
  color: "var(--color-text)",
};

const navButtonStyle: CSSProperties = {
  padding: "6px 12px",
  fontSize: 13,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  cursor: "pointer",
};
