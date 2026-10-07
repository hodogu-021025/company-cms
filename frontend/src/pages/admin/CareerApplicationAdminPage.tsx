import { useEffect, useState, type CSSProperties, type MouseEvent } from "react";
import { ApiError, downloadFile } from "../../api/client";
import {
  APPLICATION_STATUS_COLOR,
  APPLICATION_STATUS_LABEL,
  TEST_FAIL_REASON_LABEL,
  deleteApplication,
  isTestStage,
  fetchApplications,
  fetchCareerScope,
  fetchTestReview,
  updateApplicationStatus,
  type ApplicationStatus,
  type CareerApplication,
  type CareerScope,
  type TestReview,
} from "../../api/careers";
import { CareerBadge } from "../../components/CareerBadge";
import { EmptyStateCard } from "../../components/EmptyStateCard";
import { ErrorRetry } from "../../components/ErrorRetry";
import { ChatIcon } from "../../components/intranet/ChatIcon";
import { Header } from "../../components/Header";
import { Pagination } from "../../components/Pagination";
import { LogoLoader } from "../../components/LogoLoader";
import { SelectMenu } from "../../components/SelectMenu";
import { panelCardStyle, smallButtonStyle as smallButton } from "../../styles/shared";

const STATUSES: ApplicationStatus[] = ["RECEIVED", "ACCEPTED", "REJECTED"];
// 적성검사 단계: 필터로만 보고, 상태는 검사 결과로 정해져 바꾸지 않는다
const TEST_STATUSES: ApplicationStatus[] = ["TEST_FAILED"];

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 접수일은 날짜와 시간을 두 줄로 보여준다
function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${bytes}B`;
}

// 관리자 전용 채용 관리: 접수된 지원서 목록(접수일·공고·지원자·이력서·상태), 이력서 다운로드, 진행 상태 변경
export function CareerApplicationAdminPage() {
  const [filter, setFilter] = useState<ApplicationStatus | "">("");
  const [rows, setRows] = useState<CareerApplication[] | null>(null);
  // 한 페이지 10건 (공용 페이지네이션). 필터를 바꾸면 첫 페이지로
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  // loadError: 목록을 못 읽음 (다시 시도) / error: 상태 변경·메일·삭제·받기 같은 작업 실패
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  // 맡은 범위: 팀장은 자기 부서 직군만. 맡은 직군이 없는 팀장에게는 빈 목록 대신 그 사실을 알린다
  const [scope, setScope] = useState<CareerScope | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchCareerScope()
      .then((s) => !cancelled && setScope(s))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // 결과 메일을 보내는 중인 줄이 있으면 잠시 뒤 다시 읽어 보냄·실패를 보여 준다 (메일은 저장이 끝난 뒤 따로 나간다)
  const pendingMail = rows?.some((r) => r.resultMailStatus === "PENDING") ?? false;
  useEffect(() => {
    if (!pendingMail) return;
    const timer = window.setTimeout(() => setReloadKey((k) => k + 1), 3000);
    return () => window.clearTimeout(timer);
  }, [pendingMail, rows]);

  useEffect(() => {
    let cancelled = false;
    // 다시 읽을 때는 지난 오류를 지운다 (예전에는 다른 필터·쪽이 잘 읽혀도 오류 문구가 남고, 실패하면 로딩이 끝없이 돌았다)
    setLoadError(null);
    fetchApplications(filter === "" ? null : filter, page)
      .then((result) => {
        if (cancelled) return;
        // 지워서 마지막 페이지가 비었으면 한 페이지 앞으로
        if (result.content.length === 0 && page > 0) {
          setPage(page - 1);
          return;
        }
        setRows(result.content);
        setTotalPages(result.totalPages);
      })
      .catch((err) => !cancelled && setLoadError(errorMessage(err, "지원서 목록을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [filter, page, reloadKey]);

  function changeFilter(next: ApplicationStatus | "") {
    setFilter(next);
    setPage(0);
    setRows(null);
    setError(null);
  }

  // 상태는 메일 없이 저장만 한다. 결과 메일은 "결과 메일" 칸의 버튼으로 따로 보낸다 (상태를 바꾸는 손과 메일을 보내는 손을 나눈다).
  // 이미 결과 메일을 보낸 지원서는 결과를 바꾸면 지원자가 받은 메일과 달라지므로 한 번 묻는다 (바꾸면 정정 메일을 다시 보낼 수 있다)
  async function changeStatus(row: CareerApplication, status: ApplicationStatus) {
    if (status === row.status) return;
    if (
      row.resultMailStatus === "SENT" &&
      !window.confirm(
        `${row.applicantName}님에게는 이미 "${APPLICATION_STATUS_LABEL[row.status]}" 결과 메일을 보냈습니다.\n"${APPLICATION_STATUS_LABEL[status]}"(으)로 바꾸면 지원자가 받은 메일과 달라지니, 바꾼 뒤 결과 메일을 다시 보내 주세요. 바꿀까요?`,
      )
    )
      return;
    await save(row, status, false);
  }

  // 결과(합격·불합격)가 정해진 지원서에 안내 메일을 보낸다(실패했으면 다시 보낸다). 보내면 되돌릴 수 없으니 한 번 묻는다
  async function sendResultMail(row: CareerApplication) {
    const again = row.resultMailStatus === "FAILED" ? " 지난번에는 메일 서버 오류로 보내지 못했습니다." : "";
    if (!window.confirm(`${row.applicantName}님에게 "${APPLICATION_STATUS_LABEL[row.status]}" 결과 안내 메일을 보낼까요?${again}`)) return;
    await save(row, row.status, true);
  }

  async function save(row: CareerApplication, status: ApplicationStatus, sendMail: boolean) {
    setBusyId(row.id);
    setError(null);
    try {
      const updated = await updateApplicationStatus(row.id, status, sendMail);
      if (filter !== "" && updated.status !== filter) {
        // 상태 필터로 보는 중에 다른 상태로 바꿨으면 이 목록에서 빼고, 다음 쪽의 첫 건이 올라오도록 다시 읽는다
        setRows((current) => current?.filter((r) => r.id !== updated.id) ?? null);
        setReloadKey((k) => k + 1);
        return;
      }
      setRows((current) => current?.map((r) => (r.id === updated.id ? updated : r)) ?? null);
    } catch (err) {
      setError(errorMessage(err, "상태를 바꾸지 못했습니다."));
    } finally {
      setBusyId(null);
    }
  }

  // 결과 메일까지 보낸 지원서를 지운다 (발송 완료 표시에 커서를 올리면 나오는 삭제). 이력서 파일도 함께 지워진다
  async function remove(row: CareerApplication) {
    if (!window.confirm(`${row.applicantName}님의 지원서와 이력서를 지울까요? 되돌릴 수 없습니다.`)) return;
    setBusyId(row.id);
    setError(null);
    try {
      await deleteApplication(row.id);
      setRows((current) => current?.filter((r) => r.id !== row.id) ?? null);
      // 다음 페이지 첫 건이 올라오도록 이 페이지를 다시 읽는다
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err, "지원서를 지우지 못했습니다."));
    } finally {
      setBusyId(null);
    }
  }

  async function download(row: CareerApplication) {
    setBusyId(row.id);
    setError(null);
    try {
      if (!row.downloadUrl) return;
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
            onChange={changeFilter}
            minWidth={140}
            options={[
              { value: "", label: "전체 (접수 이후)" },
              ...[...STATUSES, ...TEST_STATUSES].map((s) => ({ value: s, label: APPLICATION_STATUS_LABEL[s], color: APPLICATION_STATUS_COLOR[s] })),
            ]}
          />
        </div>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)" }}>
          적성검사를 통과해 접수된 지원서입니다. 이력서와 검사 결과를 보고 진행 상태를 바꿔 주세요. 검사 불합격은 필터에서 볼 수 있습니다.
        </p>

        {error && (
          <p role="alert" style={{ margin: "0 0 12px", fontSize: 14, color: "var(--color-danger)" }}>
            {error}
          </p>
        )}

        {/* 상태 드롭다운이 카드 밖으로 펼쳐질 수 있게 카드는 넘침을 자르지 않는다 (자르면 마지막 줄에서 스크롤이 생긴다).
            표는 좁은 화면에서만 가로 스크롤 (responsive.css .table-scroll-mobile) */}
        <section style={{ ...panelCardStyle, padding: 0 }} aria-label="지원서 목록">
          {scope && !scope.all && scope.groups.length === 0 ? (
            <EmptyStateCard style={{ border: "none" }}>
              우리 팀이 맡은 채용 직군이 없어 볼 지원서가 없습니다. 직군 담당은 관리자에게 문의해 주세요.
            </EmptyStateCard>
          ) : rows === null ? (
            loadError ? (
              <ErrorRetry message={loadError} onRetry={() => setReloadKey((k) => k + 1)} style={{ margin: 0, padding: 20 }} />
            ) : (
              <LogoLoader size={28} style={{ padding: "28px 0" }} />
            )
          ) : rows.length === 0 ? (
            <p style={{ margin: 0, padding: 28, textAlign: "center", fontSize: 14, color: "var(--color-text-muted)" }}>접수된 지원서가 없습니다.</p>
          ) : (
            <div className="table-scroll-mobile">
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ color: "var(--color-text-muted)", fontSize: 12 }}>
                    <th style={{ ...thStyle, borderTopLeftRadius: 12 }}>접수일</th>
                    <th style={thStyle}>공고</th>
                    <th style={thStyle}>지원자</th>
                    <th style={thStyle}>이력서</th>
                    <th style={thStyle}>상태</th>
                    <th style={{ ...thStyle, borderTopRightRadius: 12 }}>결과 메일</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <RowGroup key={row.id} row={row} busy={busyId === row.id} open={openId === row.id} onToggle={() => setOpenId(openId === row.id ? null : row.id)} onDownload={() => void download(row)} onStatus={(s) => void changeStatus(row, s)} onNotify={() => void sendResultMail(row)} onRemove={() => void remove(row)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
      </div>
    </div>
  );
}

// 한 지원서: 요약 줄과, 펼치면 보이는 하고 싶은 말
function RowGroup({ row, busy, open, onToggle, onDownload, onStatus, onNotify, onRemove }: { row: CareerApplication; busy: boolean; open: boolean; onToggle: () => void; onDownload: () => void; onStatus: (status: ApplicationStatus) => void; onNotify: () => void; onRemove: () => void }) {
  const resultDecided = row.status === "ACCEPTED" || row.status === "REJECTED";
  // 줄 어디를 눌러도 펼치고 접는다. 이력서 받기·상태 드롭다운·이름 버튼은 제 역할이 있으니 그 클릭은 빼놓는다
  function onRowClick(e: MouseEvent<HTMLTableRowElement>) {
    if ((e.target as HTMLElement).closest("button, a, [role=listbox]")) return;
    onToggle();
  }
  return (
    <>
      <tr className="career-app-row" data-open={open} onClick={onRowClick} style={{ borderTop: "1px solid var(--color-border)" }}>
        <td style={{ ...tdStyle, whiteSpace: "nowrap", color: "var(--color-text-muted)" }}>
          {formatDate(row.createdAt)}
          <span style={{ display: "block", fontSize: 12 }}>{formatTime(row.createdAt)}</span>
        </td>
        <td style={tdStyle}>
          <span style={{ fontWeight: 600 }}>{row.postingTitle}</span>
          <span style={{ display: "block", fontSize: 12, color: "var(--color-text-muted)" }}>{row.postingGroup}</span>
        </td>
        <td style={tdStyle}>
          <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`${row.applicantName} 지원서 ${open ? "접기" : "펼치기"}`} style={{ padding: 0, border: "none", background: "transparent", color: "var(--color-text)", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", fontSize: 13 }}>
            {row.applicantName}
          </button>
          {row.withdrawn && (
            <span style={{ marginLeft: 6 }}>
              <CareerBadge tone="muted">탈퇴</CareerBadge>
            </span>
          )}
          {/* 이름 아래에 연락처. 이메일은 펼친 내용에서 보여준다 */}
          <span style={{ display: "block", fontSize: 12, color: "var(--color-text-muted)" }}>{row.applicantPhone}</span>
        </td>
        <td style={tdStyle}>
          {/* 첨부 아이콘은 이모티콘 대신 채팅과 같은 클립 그림(image/attach_icon.png) */}
          {row.downloadUrl ? (
            <button type="button" onClick={onDownload} disabled={busy} aria-label={`이력서 받기: ${row.originalFilename}`} style={{ ...linkButtonStyle, display: "inline-flex", alignItems: "center", gap: 5 }}>
              <ChatIcon name="attach" size={13} />
              {row.originalFilename}
            </button>
          ) : (
            // 결과가 정해진 지 보관 기간(180일)이 지났거나 지원자가 탈퇴해 이력서 파일을 지웠다. 지원 기록은 남는다
            <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>
              {row.originalFilename} ({row.withdrawn ? "지원자 탈퇴로 삭제됨" : "보관 기간이 지나 삭제됨"})
            </span>
          )}
          <span style={{ display: "block", fontSize: 12, color: "var(--color-text-muted)" }}>{formatBytes(row.fileSize)}</span>
        </td>
        <td style={tdStyle}>
          {isTestStage(row.status) ? (
            <span style={{ fontSize: 13, fontWeight: 700, color: APPLICATION_STATUS_COLOR[row.status] }}>{APPLICATION_STATUS_LABEL[row.status]}</span>
          ) : (
            <SelectMenu ariaLabel={`${row.applicantName} 상태`} value={row.status} onChange={onStatus} disabled={busy} minWidth={110} options={STATUSES.map((s) => ({ value: s, label: APPLICATION_STATUS_LABEL[s], color: APPLICATION_STATUS_COLOR[s] }))} />
          )}
        </td>
        <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
          {/* 결과 메일 칸: 보냈으면 발송 날짜, 보내는 중이면 그 표시, 실패했으면 다시 보내기, 결과가 정해졌는데 안 보냈으면 보내기 버튼,
              아직 결과 전이면 버튼 자리를 점선 빈 칸으로. 탈퇴한 지원자에게는 보낼 수 없다 */}
          {row.resultMailStatus === "SENT" && row.notifiedAt ? (
            // 버튼·빈 칸과 같은 크기의 초록 칸. 날짜는 월.일만 넣고 전체 날짜는 툴팁으로.
            // 커서를 올리면(키보드로 들어가도) 같은 자리에 빨간 "지원서 삭제"가 덮여 나온다 (index.css .mail-done-slot)
            <span className="mail-done-slot" style={{ position: "relative", display: "inline-flex" }}>
              <span title={`${formatDate(row.notifiedAt)} 발송`} style={{ ...mailSlotStyle, border: "1px solid var(--color-success)", backgroundColor: "color-mix(in srgb, var(--color-success) 10%, transparent)", color: "var(--color-success)", fontSize: 12, fontWeight: 600 }}>
                발송 완료 {formatDate(row.notifiedAt).slice(5)}
              </span>
              <button
                type="button"
                className="mail-done-delete"
                onClick={onRemove}
                disabled={busy}
                aria-label={`${row.applicantName} 지원서 삭제`}
                style={{ ...mailSlotStyle, position: "absolute", inset: 0, width: "100%", border: "1px solid var(--color-danger)", backgroundColor: "var(--color-danger)", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
              >
                지원서 삭제
              </button>
            </span>
          ) : row.resultMailStatus === "PENDING" ? (
            <span role="status" style={{ ...mailSlotStyle, border: "1px dashed var(--color-primary)", color: "var(--color-primary)", fontSize: 12, fontWeight: 600 }}>
              발송 중…
            </span>
          ) : row.withdrawn && resultDecided ? (
            <span style={{ ...mailSlotStyle, border: "1px dashed var(--color-border)", color: "var(--color-text-muted)", fontSize: 12, fontWeight: 500 }}>발송 불가</span>
          ) : row.resultMailStatus === "FAILED" && resultDecided ? (
            // 메일 서버 오류로 못 보냈다: 빨간 테두리의 다시 보내기
            <button
              type="button"
              onClick={onNotify}
              disabled={busy}
              title="메일 서버 오류로 보내지 못했습니다"
              aria-label={`${row.applicantName}에게 ${APPLICATION_STATUS_LABEL[row.status]} 메일 다시 보내기 (지난번 발송 실패)`}
              style={{ ...smallButton, ...mailSlotStyle, border: "1px solid var(--color-danger)", backgroundColor: "var(--color-surface)", color: "var(--color-danger)", opacity: busy ? 0.6 : 1 }}
            >
              다시 보내기
            </button>
          ) : resultDecided ? (
            // 휴가 승인의 "최종 승인" 버튼과 같은 모양. 글자는 합격·불합격 줄이 같은 크기가 되도록 고정한다 (어느 결과인지는 상태 칸에 있다)
            <button type="button" onClick={onNotify} disabled={busy} aria-label={`${row.applicantName}에게 ${APPLICATION_STATUS_LABEL[row.status]} 메일 보내기`} style={{ ...smallButton, ...mailSlotStyle, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", opacity: busy ? 0.6 : 1 }}>
              메일 보내기
            </button>
          ) : (
            // 버튼과 같은 크기의 점선 빈 칸: 결과가 정해지면 여기에 버튼이 생긴다
            <span style={{ ...mailSlotStyle, border: "1px dashed var(--color-border)", color: "var(--color-text-muted)", fontSize: 12, fontWeight: 500 }}>결과 확정 후</span>
          )}
        </td>
      </tr>
      {open && (
        <tr className="career-app-detail">
          <td colSpan={6} style={{ ...tdStyle, paddingTop: 0, paddingBottom: 14 }}>
            {/* 펼친 내용: 이메일과 추가 코멘트를 카드 안에 항목별로. 넓으면 두 칸, 좁으면 한 줄씩 */}
            <dl style={{ margin: 0, padding: "14px 16px", borderRadius: 10, border: "1px solid var(--color-border)", backgroundColor: "var(--color-bg)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px 24px", fontSize: 13, lineHeight: 1.6 }}>
              <div>
                <dt style={detailLabelStyle}>이메일</dt>
                <dd style={{ ...detailValueStyle, wordBreak: "break-all" }}>{row.applicantEmail}</dd>
              </div>
              <div>
                <dt style={detailLabelStyle}>적성검사</dt>
                <dd style={detailValueStyle}>{testSummary(row)}</dd>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <dt style={detailLabelStyle}>추가 코멘트</dt>
                <dd style={{ ...detailValueStyle, whiteSpace: "pre-wrap", wordBreak: "break-word", padding: "10px 12px", borderRadius: 8, backgroundColor: "var(--color-surface)", border: "1px solid var(--color-border)" }}>
                  {row.message ? row.message : <span style={{ color: "var(--color-text-muted)" }}>남긴 말이 없습니다.</span>}
                </dd>
              </div>
              {/* 제출된 적성검사가 있으면 문항별 답안을 펼쳐 볼 수 있다 */}
              {row.test && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <TestReviewPanel applicationId={row.id} applicantName={row.applicantName} />
                </div>
              )}
            </dl>
          </td>
        </tr>
      )}
    </>
  );
}

// 문항별 답안: 버튼을 누를 때 한 번 읽어 온다. 문항마다 지원자가 고른 보기와 정답을 표시한다
function TestReviewPanel({ applicationId, applicantName }: { applicationId: number; applicantName: string }) {
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState<TestReview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (review) return;
    setLoading(true);
    setError(null);
    try {
      setReview(await fetchTestReview(applicationId));
    } catch (err) {
      setError(errorMessage(err, "답안을 불러오지 못했습니다."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => void toggle()} aria-expanded={open} style={smallButton}>
        {open ? "문항별 답안 닫기" : "문항별 답안 보기"}
      </button>
      {open && loading && <LogoLoader size={20} style={{ padding: "12px 0" }} />}
      {open && error && <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}
      {open && review && (
        <ol aria-label={`${applicantName} 적성검사 답안`} style={{ margin: "10px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
          {review.items.map((item, index) => {
            const verdict = item.correct ? "정답" : item.answerIndex === null ? "미답" : "오답";
            return (
              <li key={item.id} style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                  <span style={{ fontWeight: 700 }}>{index + 1}.</span>
                  <CareerBadge tone={item.required ? "primary" : "muted"}>{item.required ? "필수" : `가산점 +${item.points}`}</CareerBadge>
                  <span style={{ fontSize: 12, fontWeight: 700, color: item.correct ? "var(--color-success)" : "var(--color-danger)" }}>{verdict}</span>
                </div>
                <p style={{ margin: "0 0 8px", lineHeight: 1.6, wordBreak: "keep-all" }}>{item.question}</p>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 4 }}>
                  {item.choices.map((choice, i) => {
                    const chosen = item.answerIndex === i;
                    const answer = item.correctIndex === i;
                    // 정답은 초록, 지원자가 고른 오답은 빨강. 나머지는 흐리게
                    const color = answer ? "var(--color-success)" : chosen ? "var(--color-danger)" : "var(--color-text-muted)";
                    return (
                      <li key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color, fontWeight: answer || chosen ? 600 : 400 }}>
                        <span aria-hidden="true" style={{ width: 14, textAlign: "center" }}>{chosen ? "●" : "○"}</span>
                        <span style={{ wordBreak: "keep-all" }}>{choice}</span>
                        {answer && <span style={{ fontSize: 11 }}>정답 보기</span>}
                        {chosen && !answer && <span style={{ fontSize: 11 }}>지원자 선택</span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

const thStyle: CSSProperties = { textAlign: "left", fontWeight: 600, padding: "10px 14px", whiteSpace: "nowrap", backgroundColor: "var(--color-button-bg)" };
const tdStyle: CSSProperties = { padding: "10px 14px", color: "var(--color-text)", verticalAlign: "top" };
// 펼친 카드의 항목 이름(작은 회색 대문자 느낌)과 값
const detailLabelStyle: CSSProperties = { margin: "0 0 4px", fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", color: "var(--color-text-muted)" };
const detailValueStyle: CSSProperties = { margin: 0, color: "var(--color-text)" };
// 결과 메일 칸의 자리: 버튼과 빈 칸이 같은 크기·같은 높이(옆 상태 드롭다운과 맞춤)
const mailSlotStyle: CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", width: 110, height: 36, padding: "0 12px", borderRadius: 6, whiteSpace: "nowrap" };
const linkButtonStyle: CSSProperties = { padding: 0, border: "none", background: "transparent", color: "var(--color-primary)", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", fontSize: 13, textAlign: "left" };
// 펼친 내용의 적성검사 한 줄: 필수 맞힌 수 · 가산점 · 걸린 시간 (불합격이면 사유)
function testSummary(row: CareerApplication): string {
  const t = row.test;
  if (!t) {
    if (row.status === "TEST_IN_PROGRESS") return "검사 진행 중";
    if (row.status === "TEST_FAILED") return TEST_FAIL_REASON_LABEL.NOT_TAKEN;
    return "기록 없음 (적성검사 도입 전 지원서)";
  }
  const parts = [`필수 ${t.requiredCorrect}/${t.requiredTotal}`, `가산점 ${t.bonusScore}/${t.bonusTotal}`];
  if (t.seconds !== null) parts.push(`${Math.floor(t.seconds / 60)}분 ${t.seconds % 60}초`);
  if (t.failReason) parts.push(`불합격: ${TEST_FAIL_REASON_LABEL[t.failReason]}`);
  return parts.join(" · ");
}
