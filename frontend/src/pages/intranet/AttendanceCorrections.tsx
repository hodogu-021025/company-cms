import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import {
  CORRECTION_STATUS_LABEL,
  cancelCorrection,
  formatClock,
  requestCorrection,
  type AttendanceCorrection,
  type AttendanceRecord,
  type CorrectionStatus,
} from "../../api/attendance";
import { ApiError } from "../../api/client";
import { Pagination } from "../../components/Pagination";
import type { PageResponse } from "../../api/types";
import { formatDateTime } from "../../lib/format";
import { inputStyle, labelStyle, panelCardStyle, smallButtonStyle } from "../../styles/shared";
import { describeRecord, describeRequest, formatWorkDate } from "./CorrectionApprovals";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// "2026-09-14T09:02:00" → "09:02" (time 입력칸 값)
function timeValue(iso: string | null | undefined): string {
  return iso ? formatClock(iso) : "";
}

// 근태 표의 한 날짜를 고쳐 달라는 요청 양식. 지금 기록이 있으면 그 시각으로 채워 두고 고칠 칸만 바꾼다.
// 오늘은 퇴근 전일 수 있어 퇴근을 비워 둘 수 있다.
// 끝난 초과 근무가 있으면 종료 시각도 고칠 수 있다. 자정(24:00)에 자동 종료된 날은 비워 두고 실제 끝난 시각을 적게 하고,
// 초과 근무만 한 날은 출퇴근 칸 없이 초과 근무 종료만 받는다
export function CorrectionForm({
  date,
  record,
  isToday,
  onDone,
  onCancel,
}: {
  date: string;
  record: AttendanceRecord | null;
  isToday: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const overtimeOnly = record?.overtimeOnly ?? false;
  // 끝난 초과 근무 (진행 중이면 종료 버튼으로 끝낸다)
  const overtimeStart = record?.overtimeStart && record.overtimeEnd ? formatClock(record.overtimeStart) : null;
  const autoEnded = !!record?.overtimeEnd && record.overtimeEnd.slice(0, 10) > record.workDate;
  const [inTime, setInTime] = useState(() => (overtimeOnly ? "" : timeValue(record?.clockIn)));
  const [outTime, setOutTime] = useState(() => (overtimeOnly ? "" : timeValue(record?.clockOut)));
  const [overtimeEnd, setOvertimeEnd] = useState(() => (overtimeStart && !autoEnded ? timeValue(record?.overtimeEnd) : ""));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // 알림에서 들어오거나 표 아래쪽 줄에서 열었을 때 양식이 화면 밖에 있지 않게
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    formRef.current?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, []);
  const [error, setError] = useState<string | null>(null);

  const outRequired = !isToday;
  const clockValid = overtimeOnly || (inTime !== "" && (outTime !== "" || !outRequired) && (outTime === "" || outTime > inTime));
  const overtimeValid = overtimeEnd === "" ? !overtimeOnly : overtimeStart !== null && overtimeEnd > overtimeStart;
  const valid = clockValid && overtimeValid && reason.trim() !== "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await requestCorrection({
        workDate: date,
        clockIn: overtimeOnly ? null : inTime,
        clockOut: overtimeOnly ? null : outTime || null,
        overtimeEnd: overtimeEnd || null,
        reason: reason.trim(),
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err, "정정 요청을 보내지 못했습니다."));
      setBusy(false);
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      aria-label="근태 정정 요청"
      className="question-form-enter"
      style={{ padding: "16px 20px", borderBottom: "1px solid var(--color-border)", backgroundColor: "var(--color-bg)", display: "flex", flexDirection: "column", gap: 12 }}
    >
      <strong style={{ fontSize: 15, color: "var(--color-text)" }}>
        {formatWorkDate(date)} 정정 요청
        {record && (
          <span style={{ marginLeft: 8, fontSize: 13, fontWeight: 500, color: "var(--color-text-muted)" }}>
            지금 기록 {describeRecord(record, record.workDate)}
          </span>
        )}
      </strong>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {!overtimeOnly && (
          <>
            <div style={{ width: 140 }}>
              <label htmlFor="correction-in" style={labelStyle}>
                출근
              </label>
              <input id="correction-in" type="time" value={inTime} onChange={(e) => setInTime(e.target.value)} required style={inputStyle} />
            </div>
            <div style={{ width: 140 }}>
              <label htmlFor="correction-out" style={labelStyle}>
                퇴근
              </label>
              <input id="correction-out" type="time" value={outTime} onChange={(e) => setOutTime(e.target.value)} required={outRequired} style={inputStyle} />
            </div>
          </>
        )}
        {overtimeStart && (
          <div style={{ width: 160 }}>
            <label htmlFor="correction-overtime-end" style={labelStyle}>
              초과 근무 종료
            </label>
            <input
              id="correction-overtime-end"
              type="time"
              value={overtimeEnd}
              onChange={(e) => setOvertimeEnd(e.target.value)}
              min={overtimeStart}
              required={overtimeOnly}
              style={inputStyle}
            />
          </div>
        )}
        <div style={{ flex: 1, minWidth: 220 }}>
          <label htmlFor="correction-reason" style={labelStyle}>
            사유
          </label>
          <input
            id="correction-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            placeholder="예: 외근으로 출근을 찍지 못했습니다"
            required
            style={inputStyle}
          />
        </div>
      </div>
      {error && <p style={{ margin: 0, fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" onClick={onCancel} disabled={busy} style={smallButtonStyle}>
          취소
        </button>
        <button
          type="submit"
          disabled={!valid || busy}
          style={{ ...smallButtonStyle, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", opacity: !valid || busy ? 0.5 : 1 }}
        >
          요청
        </button>
      </div>
    </form>
  );
}

const STATUS_COLOR: Record<CorrectionStatus, string> = {
  PENDING: "#d97706",
  APPROVED: "#16a34a",
  REJECTED: "var(--color-danger)",
  CANCELED: "var(--color-text-muted)",
};

// 내 정정 요청 목록 (최근 순, 10개씩). 승인 대기 중인 요청은 취소할 수 있다. 요청이 하나도 없으면 그리지 않는다
export function MyCorrections({
  data,
  onPage,
  onChanged,
}: {
  data: PageResponse<AttendanceCorrection> | null;
  onPage: (page: number) => void;
  onChanged: () => void;
}) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!data || data.totalElements === 0) return null;

  async function cancel(item: AttendanceCorrection) {
    if (!window.confirm(`${formatWorkDate(item.workDate)} 정정 요청을 취소할까요?`)) return;
    setBusyId(item.id);
    setError(null);
    try {
      await cancelCorrection(item.id);
      onChanged();
    } catch (err) {
      setError(errorMessage(err, "요청을 취소하지 못했습니다."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="내 정정 요청" style={{ ...panelCardStyle, marginTop: 20, padding: 0, overflow: "hidden" }}>
      <h2 style={{ margin: 0, padding: "16px 20px", fontSize: 17, color: "var(--color-text)", borderBottom: "1px solid var(--color-border)" }}>내 정정 요청</h2>
      {error && <p style={{ margin: 0, padding: "10px 20px 0", fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {data.content.map((item) => (
          <li key={item.id} style={{ padding: "12px 20px", borderBottom: "1px solid var(--color-border)", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 220, display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ fontSize: 14, color: "var(--color-text)", fontVariantNumeric: "tabular-nums" }}>
                <strong>{formatWorkDate(item.workDate)}</strong> <span style={{ marginLeft: 6 }}>{describeRequest({ ...item, before: null })}</span>
              </span>
              <span style={{ fontSize: 12, color: "var(--color-text-muted)", wordBreak: "break-word" }}>{item.reason}</span>
              {/* 승인된 요청: 덮어쓰기 전 기록 (추적용) */}
              {item.status === "APPROVED" && item.before && (
                <span style={{ fontSize: 12, color: "var(--color-text-muted)", fontVariantNumeric: "tabular-nums" }}>기존 {describeRecord(item.before, item.workDate)}</span>
              )}
              {item.status === "REJECTED" && item.decisionNote && (
                <span style={{ fontSize: 12, color: "var(--color-danger)" }}>반려 사유: {item.decisionNote}</span>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: STATUS_COLOR[item.status] }}>{CORRECTION_STATUS_LABEL[item.status]}</span>
              <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>
                {item.decidedAt ? `${item.deciderName ?? ""} ${formatDateTime(item.decidedAt)}`.trim() : `요청 ${formatDateTime(item.createdAt)}`}
              </span>
            </div>
            {item.status === "PENDING" && (
              <button type="button" onClick={() => void cancel(item)} disabled={busyId === item.id} style={cancelButtonStyle} aria-label={`${item.workDate} 정정 요청 취소`}>
                취소
              </button>
            )}
          </li>
        ))}
      </ul>
      {data.totalPages > 1 && (
        <div style={{ padding: "12px 0 16px" }}>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={onPage} />
        </div>
      )}
    </section>
  );
}

const cancelButtonStyle: CSSProperties = { ...smallButtonStyle, color: "var(--color-danger)" };
