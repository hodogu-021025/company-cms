import { useState, type CSSProperties } from "react";
import {
  ATTENDANCE_STATUS_LABEL,
  OVERTIME_COLOR,
  formatClock,
  formatMinutes,
  monthKey,
  oldestCorrectableDate,
  type AttendanceRecord,
  type AttendanceStatus,
  type MonthlyAttendance,
} from "../../api/attendance";
import { holidayName } from "../../api/holidays";
import { LEAVE_TYPE_LABEL, type LeaveType } from "../../api/leaves";
import { Pagination } from "../Pagination";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
// 월별 표는 한 페이지에 11일씩 (한 달이 최대 3페이지)
const ROWS_PER_PAGE = 11;

// 한 사람의 한 달 근태 표 (내 근태 화면, 팀 근태에서 한 사람을 펼쳤을 때). 달력의 공휴일 표시는 부르는 쪽이 useHolidays 로 읽어 둔다
// 그 달의 날짜를 모두 줄로 놓고 기록을 채운다. 오늘 이후는 비워 두고, 입사 뒤 지난 근무일에 기록·휴가가 없으면 "결근".
// 입사 전 날짜는 "-" 로 둔다.
// 11일씩 페이지로 나누고, 이번 달이면 오늘이 든 페이지를 먼저 보여준다.
// 팀 근태에서 한 사람을 펼칠 때도 쓴다 (그때는 correction 없이: 정정 칸을 그리지 않는다)
export function RecordsTable({
  month,
  monthly,
  todayDate,
  correction,
}: {
  month: Date;
  monthly: MonthlyAttendance;
  todayDate: string | null;
  correction?: {
    // 승인 대기 중인 정정 요청이 있는 날짜 (다시 요청할 수 없다)
    pendingDates: ReadonlySet<string>;
    onRequest: (date: string, record: AttendanceRecord | null, isToday: boolean) => void;
  };
}) {
  // 정정할 수 있는 가장 이른 날 (지난달 1일). 그 전 날짜에는 정정 버튼을 두지 않는다
  const oldest = todayDate ? oldestCorrectableDate(todayDate) : "";
  const byDate = new Map(monthly.records.map((r) => [r.workDate, r]));
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const leaveOf = (iso: string): LeaveType | null => monthly.leaves.find((l) => l.startDate <= iso && iso <= l.endDate)?.type ?? null;
  const rows = Array.from({ length: days }, (_, i) => {
    const d = new Date(month.getFullYear(), month.getMonth(), i + 1);
    const iso = `${monthKey(d)}-${String(d.getDate()).padStart(2, "0")}`;
    // 승인된 휴가 날은 미래여도 보여준다
    const leave = leaveOf(iso);
    return { iso, d, record: byDate.get(iso) ?? null, leave, future: todayDate !== null && iso > todayDate && leave === null, isToday: iso === todayDate };
  }).filter((r) => !r.future);
  const totalPages = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE));
  const [page, setPage] = useState(() => {
    const todayIndex = rows.findIndex((r) => r.isToday);
    return todayIndex >= 0 ? Math.floor(todayIndex / ROWS_PER_PAGE) : 0;
  });
  if (rows.length === 0) {
    return <p style={{ margin: 0, padding: 28, textAlign: "center", fontSize: 14, color: "var(--color-text-muted)" }}>아직 오지 않은 달입니다.</p>;
  }
  const current = Math.min(page, totalPages - 1);
  const visible = rows.slice(current * ROWS_PER_PAGE, (current + 1) * ROWS_PER_PAGE);
  return (
    <div style={{ overflowX: "auto", paddingBottom: totalPages > 1 ? 16 : 0 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead>
          <tr style={{ color: "var(--color-text-muted)", fontSize: 13 }}>
            {["날짜", "출근", "퇴근", "근무시간", "초과 근무", "상태", ...(correction ? [""] : [])].map((h) => (
              <th
                key={h}
                scope="col"
                style={{
                  textAlign: "left",
                  fontWeight: 600,
                  padding: "10px 16px",
                  borderBottom: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-button-bg)",
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map(({ iso, d, record, leave, isToday }) => {
              const weekend = d.getDay() === 0 || d.getDay() === 6;
              const holiday = holidayName(iso);
              const offDay = weekend || holiday !== null;
              return (
                <tr
                  key={iso}
                  style={{
                    // 쉬는 날은 글자를 흐리게 하는 대신 줄 배경을 옅게 깐다 (흐린 글씨보다 읽기 쉽고 구분도 된다)
                    backgroundColor: isToday
                      ? "color-mix(in srgb, var(--color-primary) 8%, transparent)"
                      : offDay
                        ? "color-mix(in srgb, var(--color-text-muted) 7%, transparent)"
                        : undefined,
                    color: "var(--color-text)",
                  }}
                >
                  <td style={{ ...cellStyle, width: 116 }}>
                    <span style={{ fontWeight: 600, color: holiday || d.getDay() === 0 ? "var(--color-danger)" : undefined }}>
                      {d.getMonth() + 1}/{d.getDate()}
                    </span>{" "}
                    <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>({WEEKDAYS[d.getDay()]})</span>
                  </td>
                  {/* 초과 근무만 한 날은 출근·퇴근·정규 근무가 없다 */}
                  <td style={cellStyle}>{record && !record.overtimeOnly ? formatClock(record.clockIn) : "-"}</td>
                  <td style={cellStyle}>{record?.clockOut && !record.overtimeOnly ? formatClock(record.clockOut) : "-"}</td>
                  <td style={cellStyle}>
                    {record?.overtimeOnly ? "-" : record?.workedMinutes != null ? formatMinutes(record.workedMinutes) : record ? "근무 중" : "-"}
                  </td>
                  {/* 초과 근무: 끝난 구간은 서버가 센 분, 진행 중이면 "진행 중", 없으면 - */}
                  <td style={cellStyle}>
                    {record?.overtimeStart && !record.overtimeEnd ? (
                      <span style={{ fontWeight: 600, color: OVERTIME_COLOR }} title="초과 근무">
                        진행 중
                      </span>
                    ) : record != null && record.overtimeMinutes > 0 ? (
                      <span style={{ fontWeight: 600, color: OVERTIME_COLOR }} title="초과 근무">
                        {formatMinutes(record.overtimeMinutes)}
                      </span>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td style={cellStyle}>
                    {record?.overtimeOnly ? (
                      <span style={{ color: OVERTIME_COLOR, fontWeight: 600 }}>초과 근무</span>
                    ) : record ? (
                      <StatusBadge status={record.status} />
                    ) : leave ? (
                      <LeaveBadge type={leave} />
                    ) : holiday ? (
                      <span style={{ color: "var(--color-danger)" }}>{holiday}</span>
                    ) : weekend ? (
                      "주말"
                    ) : isToday ? (
                      "출근 전"
                    ) : iso < monthly.joinedOn ? (
                      <span style={{ color: "var(--color-text-muted)" }}>-</span>
                    ) : (
                      <AbsentBadge />
                    )}
                  </td>
                  {/* 정정 요청: 입사 뒤, 지난달 1일 이후의 근무일(또는 기록이 있는 날). 기록 없는 휴가 날과 아직 끝나지 않은
                      초과 근무만 한 날은 빼고, 대기 중이면 표시만. 초과 근무만 한 날은 초과 근무 종료 시각만 고친다 */}
                  {correction && (
                    <td style={{ ...cellStyle, textAlign: "right", width: 72 }}>
                      {correction.pendingDates.has(iso) ? (
                        <span style={{ fontSize: 12, fontWeight: 600, color: OVERTIME_COLOR }}>정정 대기</span>
                      ) : iso >= monthly.joinedOn && iso >= oldest && (record ? !record.overtimeOnly || record.overtimeEnd !== null : !offDay && !leave) ? (
                        <button
                          type="button"
                          onClick={() => correction.onRequest(iso, record, isToday)}
                          style={correctButtonStyle}
                          aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 정정 요청`}
                        >
                          정정
                        </button>
                      ) : null}
                    </td>
                  )}
                </tr>
              );
          })}
        </tbody>
      </table>
      <Pagination page={current} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}

const STATUS_COLOR: Record<AttendanceStatus, string> = {
  NORMAL: "#16a34a",
  LATE: "#d97706",
  EARLY_LEAVE: "#d97706",
  LATE_EARLY_LEAVE: "#dc2626",
};

// 승인된 휴가 날 (연차·반차·병가): 파란 배지
function LeaveBadge({ type }: { type: LeaveType }) {
  return (
    <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 12, fontWeight: 600, color: "var(--color-primary)", border: "1px solid var(--color-primary)", backgroundColor: "color-mix(in srgb, var(--color-primary) 10%, transparent)" }}>
      {LEAVE_TYPE_LABEL[type]}
    </span>
  );
}

// 입사 뒤 지난 근무일에 출근 기록도 휴가도 없는 날
function AbsentBadge() {
  const color = STATUS_COLOR.LATE_EARLY_LEAVE;
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        color,
        border: `1px solid ${color}`,
        backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)`,
      }}
    >
      결근
    </span>
  );
}

// 지각과 조퇴가 겹친 날은 "지각", "조퇴" 배지를 하나씩 따로 붙인다
const STATUS_PARTS: Record<AttendanceStatus, AttendanceStatus[]> = {
  NORMAL: ["NORMAL"],
  LATE: ["LATE"],
  EARLY_LEAVE: ["EARLY_LEAVE"],
  LATE_EARLY_LEAVE: ["LATE", "EARLY_LEAVE"],
};

function StatusBadge({ status }: { status: AttendanceStatus }) {
  return (
    // 넓은 화면에서는 한 줄로, 좁은 화면에서 칸이 모자라면 아래로 내려 표가 넘치지 않게 한다
    <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 4, verticalAlign: "middle" }}>
      {STATUS_PARTS[status].map((part) => {
        const color = STATUS_COLOR[part];
        return (
          <span
            key={part}
            style={{
              display: "inline-block",
              padding: "2px 8px",
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 600,
              color,
              border: `1px solid ${color}`,
              backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)`,
            }}
          >
            {ATTENDANCE_STATUS_LABEL[part]}
          </span>
        );
      })}
    </span>
  );
}

// 시각·시간은 자릿수가 흔들리지 않게 고정폭 숫자로 쓴다 (세로로 훑을 때 자리가 맞는다)
const cellStyle: CSSProperties = {
  padding: "12px 16px",
  borderBottom: "1px solid var(--color-border)",
  whiteSpace: "nowrap",
  fontVariantNumeric: "tabular-nums",
};

// 표 끝의 "정정" 버튼: 매일 줄마다 있어 눈에 띄지 않게 글자만
const correctButtonStyle: CSSProperties = {
  padding: 0,
  border: "none",
  background: "transparent",
  fontSize: 12,
  fontWeight: 600,
  color: "var(--color-text-muted)",
  cursor: "pointer",
  fontFamily: "inherit",
};

