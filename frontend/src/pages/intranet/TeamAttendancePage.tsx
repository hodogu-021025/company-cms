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
import { ErrorRetry } from "../../components/ErrorRetry";
import { LogoLoader } from "../../components/LogoLoader";
import { Pagination } from "../../components/Pagination";
import { SelectMenu } from "../../components/SelectMenu";
import { RecordsTable } from "../../components/intranet/AttendanceRecordsTable";
import { useHolidays } from "../../api/holidays";
import { LEAVE_TYPE_LABEL } from "../../api/leaves";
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

// 팀별 오늘 현황의 팀 순서 (공지 탭과 같다). 목록에 없는 팀은 뒤에 이름순
const TEAM_ORDER = ["개발팀", "운영팀", "영업팀", "경영진"];

// 팀 카드의 탭: 근무 중(오늘 출근한 사람: 근무·초과 근무·퇴근) / 출근 전 / 기타(휴가·병가 등).
// 탭을 누르면 그 사람들 이름이 아래에 펼쳐지고, 다시 누르면 접힌다
const TEAM_TABS = [
  { key: "work", label: "근무 중", states: ["WORKING", "OVERTIME", "DONE"] },
  { key: "before", label: "출근 전", states: ["BEFORE"] },
  { key: "other", label: "기타", states: ["LEAVE"] },
] as const satisfies readonly { key: string; label: string; states: readonly TeamTodayState[] }[];
type TeamTabKey = (typeof TEAM_TABS)[number]["key"];

// 이름 옆 작은 표시: 근무 중 탭은 초과 근무·퇴근한 사람을, 기타 탭은 휴가 종류를 붙인다
function nameNote(m: TeamAttendanceMember) {
  if (m.today.state === "LEAVE") return m.today.leaveType ? LEAVE_TYPE_LABEL[m.today.leaveType] : TEAM_TODAY_LABEL.LEAVE;
  if (m.today.state === "OVERTIME") return "초과 근무";
  if (m.today.state === "DONE") return TEAM_TODAY_LABEL.DONE;
  return null;
}

// 팀 카드 막대의 상태 순서와 색 (출근한 사람 → 휴가 → 출근 전)
const BAR_STATES: TeamTodayState[] = ["WORKING", "OVERTIME", "DONE", "LEAVE", "BEFORE"];
const BAR_COLOR: Record<TeamTodayState, string> = {
  WORKING: "var(--color-primary)",
  OVERTIME: OVERTIME_COLOR,
  DONE: "color-mix(in srgb, var(--color-text) 65%, transparent)",
  LEAVE: "color-mix(in srgb, var(--color-text-muted) 55%, transparent)",
  BEFORE: "color-mix(in srgb, var(--color-text-muted) 22%, transparent)",
  OFF: "color-mix(in srgb, var(--color-text-muted) 22%, transparent)",
};

function countStates(members: TeamAttendanceMember[]) {
  return COUNTED_STATES.map((state) => [state, members.filter((m) => m.today.state === state).length] as const).filter(([, n]) => n > 0);
}

// 오늘 현황을 팀별로 나눈다 (부서가 없는 사람은 세지 않는다)
function groupByTeam(members: TeamAttendanceMember[]) {
  const byTeam = new Map<string, TeamAttendanceMember[]>();
  for (const m of members) {
    if (m.department) byTeam.set(m.department, [...(byTeam.get(m.department) ?? []), m]);
  }
  const rank = (team: string) => (TEAM_ORDER.includes(team) ? TEAM_ORDER.indexOf(team) : TEAM_ORDER.length);
  return [...byTeam.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, "ko")).map(([team, people]) => ({ team, people }));
}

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
  // 오늘 현황은 부서에 배정된 사람만 센다 (미배정은 아래 표에만 나온다)
  const assigned = members.filter((m) => m.department);
  const counts = countStates(assigned);
  const teams = groupByTeam(assigned);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px" }}>
        {error && <ErrorRetry message={error} onRetry={() => setReloadKey((k) => k + 1)} />}

        {/* 오늘: 전체 상태별 인원, 그 아래 팀별 카드 (출근 인원·상태 막대·아직 출근 전인 사람) */}
        {data && assigned.length > 0 && (
          <div aria-label="오늘 현황" style={{ ...panelCardStyle, padding: "16px 20px", marginBottom: 16 }}>
            <div style={{ display: "flex", gap: "10px 16px", flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginRight: 4 }}>
                <strong style={{ fontSize: 16, color: "var(--color-text)" }}>오늘</strong>
                <span style={{ fontSize: 13, color: "var(--color-text-muted)", fontVariantNumeric: "tabular-nums" }}>전체 {assigned.length}명</span>
              </div>
              <StateCounts counts={counts} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 12, marginTop: 14 }}>
              {teams.map(({ team, people }) => (
                <TeamTodayCard key={team} team={team} people={people} />
              ))}
            </div>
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

// 팀 하나의 오늘: 머리에 팀 이름과 출근한 인원, 상태별 색 막대, 근무 중 / 출근 전 / 기타 탭.
// 탭을 누르면 그 사람들 이름이 펼쳐진다 (사람이 없는 탭은 누를 수 없다)
function TeamTodayCard({ team, people }: { team: string; people: TeamAttendanceMember[] }) {
  const [open, setOpen] = useState<TeamTabKey | null>(null);
  const clockedIn = people.filter((m) => m.today.clockIn).length;
  const segments = BAR_STATES.map((state) => [state, people.filter((m) => m.today.state === state).length] as const).filter(([, n]) => n > 0);
  const tabs = TEAM_TABS.map((tab) => ({ ...tab, people: people.filter((m) => (tab.states as readonly TeamTodayState[]).includes(m.today.state)) }));
  const offToday = people.every((m) => m.today.state === "OFF");
  const openTab = tabs.find((tab) => tab.key === open);
  return (
    <section
      aria-label={`${team} 오늘 현황`}
      style={{ display: "flex", flexDirection: "column", gap: 10, padding: "14px 16px", borderRadius: 10, border: "1px solid var(--color-border)", backgroundColor: "var(--color-bg)" }}
    >
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 15, color: "var(--color-text)" }}>{team}</strong>
        <span style={{ fontSize: 13, color: "var(--color-text-muted)", fontVariantNumeric: "tabular-nums" }}>
          출근 <strong style={{ fontSize: 15, color: "var(--color-text)" }}>{clockedIn}</strong> / {people.length}명
        </span>
      </div>
      <div aria-hidden="true" style={{ display: "flex", gap: 2, height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: BAR_COLOR.OFF }}>
        {segments.map(([state, n]) => (
          <span key={state} style={{ flex: n, backgroundColor: BAR_COLOR[state] }} />
        ))}
      </div>
      {offToday ? (
        <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>{TEAM_TODAY_LABEL.OFF}</span>
      ) : (
        <div style={{ display: "flex", gap: 4, padding: 3, borderRadius: 8, backgroundColor: "var(--color-button-bg)" }}>
          {tabs.map((tab) => {
            const active = open === tab.key;
            const empty = tab.people.length === 0;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                aria-label={`${tab.label} ${tab.people.length}명`}
                disabled={empty}
                onClick={() => setOpen(active ? null : tab.key)}
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "center",
                  gap: 5,
                  padding: "6px 4px",
                  fontSize: 12.5,
                  fontWeight: 600,
                  borderRadius: 6,
                  border: "none",
                  cursor: empty ? "default" : "pointer",
                  backgroundColor: active ? "var(--color-surface)" : "transparent",
                  boxShadow: active ? "0 1px 3px rgba(15, 23, 42, 0.12)" : "none",
                  color: active ? "var(--color-primary)" : empty ? "color-mix(in srgb, var(--color-text-muted) 60%, transparent)" : "var(--color-text-muted)",
                  whiteSpace: "nowrap",
                }}
              >
                {tab.label}
                <strong style={{ fontSize: 14, fontVariantNumeric: "tabular-nums", color: active ? "var(--color-primary)" : empty ? "inherit" : "var(--color-text)" }}>
                  {tab.people.length}
                </strong>
              </button>
            );
          })}
        </div>
      )}
      {openTab && (
        <div aria-label={`${team} ${openTab.label}`} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {openTab.people.map((m) => {
            const note = nameNote(m);
            return (
              <span key={m.userId} style={nameChipStyle}>
                {m.name}
                {note && <span style={{ marginLeft: 5, fontSize: 11, fontWeight: 500, color: "var(--color-text-muted)" }}>{note}</span>}
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}

// 오늘 상태별 인원 배지 ("● 근무 중 3명"). 점 색은 팀 카드 막대와 같아 막대 색의 범례도 된다.
// 셀 사람이 없으면(주말·공휴일) 휴무
function StateCounts({ counts }: { counts: ReturnType<typeof countStates> }) {
  if (counts.length === 0) return <span style={{ fontSize: 14, color: "var(--color-text-muted)" }}>{TEAM_TODAY_LABEL.OFF}</span>;
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {counts.map(([state, n]) => (
        <span
          key={state}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            padding: "5px 12px 5px 10px",
            borderRadius: 999,
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg)",
            fontSize: 13,
            fontWeight: 600,
            color: "var(--color-text)",
          }}
        >
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: BAR_COLOR[state], flexShrink: 0 }} />
          {TEAM_TODAY_LABEL[state]}{" "}
          <strong style={{ fontSize: 15, fontWeight: 800, color: SUMMARY_NUMBER_COLOR[state] ?? "var(--color-text)", fontVariantNumeric: "tabular-nums" }}>{n}</strong>
          <span style={{ marginLeft: -4, fontWeight: 500, color: "var(--color-text-muted)" }}>명</span>
        </span>
      ))}
    </div>
  );
}

// 배지 숫자 색: 근무·초과 근무만 상태색, 나머지는 읽기 쉽게 본문색 (회색 숫자는 잘 안 읽혔다)
const SUMMARY_NUMBER_COLOR: Partial<Record<TeamTodayState, string>> = {
  WORKING: "var(--color-primary)",
  OVERTIME: OVERTIME_COLOR,
};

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
  const [attempt, setAttempt] = useState(0);
  useHolidays([month.getFullYear()]);
  const key = monthKey(month);
  useEffect(() => {
    let cancelled = false;
    // 달을 옮기거나 다시 시도하면 지난 오류와 기록을 지운다 (예전에는 오류가 다른 달에도 그대로 남았다)
    setError(null);
    setMonthly(null);
    fetchTeamMemberAttendance(userId, key)
      .then((m) => !cancelled && setMonthly(m))
      .catch((err) => !cancelled && setError(errorMessage(err, "기록을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [userId, key, attempt]);
  if (error) return <ErrorRetry message={error} onRetry={() => setAttempt((n) => n + 1)} style={{ margin: 0, padding: 16 }} />;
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

const nameChipStyle: CSSProperties = {
  padding: "3px 10px",
  fontSize: 12,
  fontWeight: 600,
  borderRadius: 999,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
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
