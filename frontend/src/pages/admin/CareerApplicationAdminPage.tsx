import { useEffect, useState, type CSSProperties } from "react";
import { ApiError, downloadFile } from "../../api/client";
import {
  APPLICATION_STATUS_COLOR,
  APPLICATION_STATUS_LABEL,
  fetchApplications,
  updateApplicationStatus,
  type ApplicationStatus,
  type CareerApplication,
} from "../../api/careers";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { SelectMenu } from "../../components/SelectMenu";
import { panelCardStyle } from "../../styles/shared";

const STATUSES: ApplicationStatus[] = ["RECEIVED", "REVIEWING", "ACCEPTED", "REJECTED"];

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${bytes}B`;
}

// 관리자 전용 채용 관리: 접수된 지원서 목록, 이력서 다운로드, 진행 상태 변경
export function CareerApplicationAdminPage() {
  const [filter, setFilter] = useState<ApplicationStatus | "">("");
  const [rows, setRows] = useState<CareerApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    fetchApplications(filter === "" ? null : filter)
      .then((list) => !cancelled && setRows(list))
      .catch((err) => !cancelled && setError(errorMessage(err, "지원서 목록을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [filter]);

  async function changeStatus(row: CareerApplication, status: ApplicationStatus) {
    if (status === row.status) return;
    setBusyId(row.id);
    setError(null);
    try {
      const updated = await updateApplicationStatus(row.id, status);
      setRows((current) => current?.map((r) => (r.id === updated.id ? updated : r)) ?? null);
    } catch (err) {
      setError(errorMessage(err, "상태를 바꾸지 못했습니다."));
    } finally {
      setBusyId(null);
    }
  }

  async function download(row: CareerApplication) {
    setBusyId(row.id);
    setError(null);
    try {
      await downloadFile(row.downloadUrl, row.originalFilename);
    } catch (err) {
      setError(errorMessage(err, "이력서를 받지 못했습니다."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8, flexWrap: "wrap" }}>
          <h1 style={{ margin: 0, color: "var(--color-text)" }}>채용 관리</h1>
          <SelectMenu
            ariaLabel="상태별 보기"
            value={filter}
            onChange={setFilter}
            minWidth={140}
            options={[{ value: "", label: "전체" }, ...STATUSES.map((s) => ({ value: s, label: APPLICATION_STATUS_LABEL[s] }))]}
          />
        </div>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)" }}>
          채용공고에서 접수된 지원서입니다. 이력서를 받아 보고 진행 상태를 바꿔 주세요.
        </p>

        {error && <p style={{ margin: "0 0 12px", fontSize: 14, color: "var(--color-danger)" }}>{error}</p>}

        <section style={{ ...panelCardStyle, padding: 0, overflow: "hidden" }} aria-label="지원서 목록">
          {rows === null ? (
            <LogoLoader size={28} style={{ padding: "28px 0" }} />
          ) : rows.length === 0 ? (
            <p style={{ margin: 0, padding: 28, textAlign: "center", fontSize: 14, color: "var(--color-text-muted)" }}>접수된 지원서가 없습니다.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ color: "var(--color-text-muted)", fontSize: 12 }}>
                    <th style={thStyle}>접수일</th>
                    <th style={thStyle}>공고</th>
                    <th style={thStyle}>지원자</th>
                    <th style={thStyle}>연락처</th>
                    <th style={thStyle}>이력서</th>
                    <th style={thStyle}>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <RowGroup key={row.id} row={row} busy={busyId === row.id} open={openId === row.id} onToggle={() => setOpenId(openId === row.id ? null : row.id)} onDownload={() => void download(row)} onStatus={(s) => void changeStatus(row, s)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// 한 지원서: 요약 줄과, 펼치면 보이는 하고 싶은 말
function RowGroup({ row, busy, open, onToggle, onDownload, onStatus }: { row: CareerApplication; busy: boolean; open: boolean; onToggle: () => void; onDownload: () => void; onStatus: (status: ApplicationStatus) => void }) {
  return (
    <>
      <tr style={{ borderTop: "1px solid var(--color-border)" }}>
        <td style={{ ...tdStyle, whiteSpace: "nowrap", color: "var(--color-text-muted)" }}>{formatDate(row.createdAt)}</td>
        <td style={tdStyle}>
          <span style={{ fontWeight: 600 }}>{row.postingTitle}</span>
          <span style={{ display: "block", fontSize: 12, color: "var(--color-text-muted)" }}>{row.postingGroup}</span>
        </td>
        <td style={tdStyle}>
          <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`${row.applicantName} 지원서 ${open ? "접기" : "펼치기"}`} style={{ padding: 0, border: "none", background: "transparent", color: "var(--color-text)", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", fontSize: 13 }}>
            {row.applicantName} {open ? "▴" : "▾"}
          </button>
          <span style={{ display: "block", fontSize: 12, color: "var(--color-text-muted)" }}>{row.applicantEmail}</span>
        </td>
        <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{row.applicantPhone}</td>
        <td style={tdStyle}>
          <button type="button" onClick={onDownload} disabled={busy} aria-label={`이력서 받기: ${row.originalFilename}`} style={linkButtonStyle}>
            📎 {row.originalFilename}
          </button>
          <span style={{ display: "block", fontSize: 12, color: "var(--color-text-muted)" }}>{formatBytes(row.fileSize)}</span>
        </td>
        <td style={tdStyle}>
          <SelectMenu ariaLabel={`${row.applicantName} 상태`} value={row.status} onChange={onStatus} disabled={busy} minWidth={110} options={STATUSES.map((s) => ({ value: s, label: APPLICATION_STATUS_LABEL[s] }))} />
          <span style={{ display: "block", marginTop: 4, fontSize: 12, fontWeight: 600, color: APPLICATION_STATUS_COLOR[row.status] }}>{APPLICATION_STATUS_LABEL[row.status]}</span>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={6} style={{ ...tdStyle, paddingTop: 0, backgroundColor: "var(--color-bg)" }}>
            <div style={{ padding: "10px 12px", borderRadius: 8, fontSize: 13, lineHeight: 1.6, color: "var(--color-text)", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
              {row.message ? row.message : <span style={{ color: "var(--color-text-muted)" }}>남긴 말이 없습니다.</span>}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

const thStyle: CSSProperties = { textAlign: "left", fontWeight: 600, padding: "10px 14px", whiteSpace: "nowrap", backgroundColor: "var(--color-button-bg)" };
const tdStyle: CSSProperties = { padding: "10px 14px", color: "var(--color-text)", verticalAlign: "top" };
const linkButtonStyle: CSSProperties = { padding: 0, border: "none", background: "transparent", color: "var(--color-primary)", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", fontSize: 13, textAlign: "left" };
