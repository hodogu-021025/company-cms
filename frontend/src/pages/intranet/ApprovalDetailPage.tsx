import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ACTION_LABEL,
  approvalAttachmentPath,
  approveApproval,
  copyApproval,
  deleteApproval,
  fetchApproval,
  formatAmount,
  rejectApproval,
  stepLabel,
  submitApproval,
  withdrawApproval,
  type ApprovalDetail,
  type ApprovalStep,
} from "../../api/approvals";
import { ApiError, downloadFile } from "../../api/client";
import { ErrorRetry } from "../../components/ErrorRetry";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { formatBytes, formatDate, formatDateTime } from "../../lib/format";
import { inputStyle, panelCardStyle, smallButtonStyle } from "../../styles/shared";
import { FormBadge, StatusBadge } from "../../components/intranet/ApprovalBits";

function message(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 결재 문서 상세: 결재선 도장 칸, 본문, 첨부, 참조자, 처리 이력, 그리고 지금 할 수 있는 동작
// (기안자: 수정·삭제·상신·회수·다시 기안, 결재자: 승인·반려)
export function ApprovalDetailPage() {
  const { id } = useParams();
  const docId = Number(id);
  const navigate = useNavigate();
  const [doc, setDoc] = useState<ApprovalDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  // 권한이 없거나(403) 없는 문서(404)가 아니면 다시 시도할 수 있다 (일시적인 끊김 등)
  const [retryable, setRetryable] = useState(false);
  const [deciding, setDeciding] = useState<{ action: "approve" | "reject"; comment: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    return fetchApproval(docId)
      .then((d) => {
        setDoc(d);
        setNotFound(null);
      })
      .catch((err) => {
        setRetryable(!(err instanceof ApiError && (err.status === 403 || err.status === 404)));
        setNotFound(message(err, "문서를 불러오지 못했습니다."));
      });
  }, [docId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<ApprovalDetail | void>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      if (next) setDoc(next);
      setDeciding(null);
    } catch (err) {
      // 다른 사람이 먼저 결재했을 수 있어 새로 읽고 이유를 보여 준다
      await load();
      setError(message(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <div>
        <Header />
        <div style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px" }}>
          {retryable ? (
            <ErrorRetry
              message={notFound}
              onRetry={() => {
                setNotFound(null);
                void load();
              }}
            />
          ) : (
            <p style={{ color: "var(--color-danger)" }}>{notFound}</p>
          )}
          <Link to="/intranet/approval">결재함으로</Link>
        </div>
      </div>
    );
  }
  if (!doc) {
    return (
      <div>
        <Header />
        <LogoLoader />
      </div>
    );
  }

  const p = doc.permissions;

  return (
    <div>
      <Header />
      {/* 결재함·기안하기와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 56px" }}>
        <Link to="/intranet/approval" style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
          결재함
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", margin: "10px 0 6px" }}>
          <FormBadge form={doc.form} />
          <StatusBadge doc={{ status: doc.status, waitingFor: waitingFor(doc) }} />
          {doc.docNo && <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>문서번호 {doc.docNo}</span>}
        </div>
        <h1 style={{ margin: "0 0 6px", fontSize: 24 }}>{doc.title}</h1>
        <p style={{ margin: "0 0 20px", fontSize: 13, color: "var(--color-text-muted)" }}>
          기안 {doc.drafterName}
          {doc.drafterDepartment && ` · ${doc.drafterDepartment}`}
          {doc.submittedAt ? ` · 상신 ${formatDateTime(doc.submittedAt)}` : ` · 작성 ${formatDateTime(doc.createdAt)}`}
        </p>

        <StampLine doc={doc} />

        <section style={{ ...panelCardStyle, marginTop: 16 }} aria-label="본문">
          {doc.form === "EXPENSE" && (
            <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "8px 16px", margin: "0 0 16px", fontSize: 14 }}>
              <dt style={termStyle}>지출 금액</dt>
              <dd style={{ margin: 0, fontWeight: 700 }}>{formatAmount(doc.amount)}</dd>
              <dt style={termStyle}>지출일</dt>
              <dd style={{ margin: 0 }}>{doc.expenseDate ?? "-"}</dd>
              <dt style={termStyle}>거래처·사용처</dt>
              <dd style={{ margin: 0 }}>{doc.payee}</dd>
            </dl>
          )}
          <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 15, lineHeight: 1.7, color: "var(--color-text)" }}>{doc.content}</div>

          {doc.attachments.length > 0 && (
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--color-border)" }}>
              <strong style={{ fontSize: 14 }}>첨부파일</strong>
              <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                {doc.attachments.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => void downloadFile(approvalAttachmentPath(a.id), a.filename).catch(() => setError("첨부파일을 받지 못했습니다."))}
                      style={{ padding: 0, border: "none", background: "transparent", color: "var(--color-primary)", cursor: "pointer", fontSize: 14, fontFamily: "inherit" }}
                    >
                      {a.filename}
                    </button>{" "}
                    <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{formatBytes(a.size)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {doc.ccs.length > 0 && (
            <p style={{ margin: "16px 0 0", fontSize: 13, color: "var(--color-text-muted)" }}>참조: {doc.ccs.map((c) => c.name).join(", ")}</p>
          )}
        </section>

        {error && (
          <p role="alert" style={{ margin: "12px 0 0", fontSize: 14, color: "var(--color-danger)" }}>
            {error}
          </p>
        )}

        {/* 결재자: 승인(의견 선택)·반려(사유 필수) */}
        {p.decide && (
          <section aria-label="결재" style={{ ...panelCardStyle, marginTop: 16, display: "flex", flexDirection: "column", gap: 10 }}>
            <strong style={{ fontSize: 14 }}>내 결재 차례입니다</strong>
            {deciding ? (
              <>
                <textarea
                  autoFocus
                  value={deciding.comment}
                  onChange={(e) => setDeciding({ ...deciding, comment: e.target.value })}
                  maxLength={500}
                  rows={3}
                  placeholder={deciding.action === "reject" ? "반려 사유 (필수)" : "의견 (선택)"}
                  aria-label={deciding.action === "reject" ? "반려 사유" : "승인 의견"}
                  style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <button type="button" onClick={() => setDeciding(null)} disabled={busy} style={smallButtonStyle}>
                    취소
                  </button>
                  {deciding.action === "reject" ? (
                    <button
                      type="button"
                      disabled={busy || !deciding.comment.trim()}
                      onClick={() => void run(() => rejectApproval(doc.id, deciding.comment.trim()), "반려하지 못했습니다.")}
                      style={{ ...smallButtonStyle, ...dangerFill, opacity: busy || !deciding.comment.trim() ? 0.6 : 1 }}
                    >
                      반려 확정
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void run(() => approveApproval(doc.id, deciding.comment.trim() || null), "승인하지 못했습니다.")}
                      style={{ ...smallButtonStyle, ...primaryFill, opacity: busy ? 0.6 : 1 }}
                    >
                      승인 확정
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" onClick={() => setDeciding({ action: "reject", comment: "" })} style={{ ...smallButtonStyle, borderColor: "var(--color-danger)", color: "var(--color-danger)" }}>
                  반려
                </button>
                <button type="button" onClick={() => setDeciding({ action: "approve", comment: "" })} style={{ ...smallButtonStyle, ...primaryFill }}>
                  승인
                </button>
              </div>
            )}
          </section>
        )}

        {/* 기안자 동작 */}
        {(p.edit || p.delete || p.submit || p.withdraw || p.copy) && (
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
            {p.delete && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm("임시저장한 문서를 삭제할까요?")) return;
                  void run(async () => {
                    await deleteApproval(doc.id);
                    navigate("/intranet/approval?box=DRAFTED", { replace: true });
                  }, "삭제하지 못했습니다.");
                }}
                style={{ ...smallButtonStyle, borderColor: "var(--color-danger)", color: "var(--color-danger)" }}
              >
                삭제
              </button>
            )}
            {p.withdraw && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm("결재 요청을 회수할까요? 회수하면 고친 뒤 다시 상신할 수 있습니다.")) return;
                  void run(() => withdrawApproval(doc.id), "회수하지 못했습니다.");
                }}
                style={smallButtonStyle}
              >
                회수
              </button>
            )}
            {p.copy && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const copy = await copyApproval(doc.id);
                    navigate(`/intranet/approval/${copy.id}/edit`);
                  }, "다시 기안하지 못했습니다.")
                }
                style={smallButtonStyle}
              >
                이 내용으로 다시 기안
              </button>
            )}
            {p.edit && (
              <Link to={`/intranet/approval/${doc.id}/edit`} style={{ ...smallButtonStyle, textDecoration: "none" }}>
                수정
              </Link>
            )}
            {p.submit && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm("상신하면 결재가 끝날 때까지 고칠 수 없습니다. 상신할까요?")) return;
                  void run(() => submitApproval(doc.id), "상신하지 못했습니다.");
                }}
                style={{ ...smallButtonStyle, ...primaryFill }}
              >
                상신
              </button>
            )}
          </div>
        )}

        {doc.history.length > 0 && (
          <section aria-label="처리 이력" style={{ marginTop: 28 }}>
            <h2 style={{ fontSize: 15, margin: "0 0 10px" }}>처리 이력</h2>
            <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
              {doc.history.map((h, index) => (
                <li key={index} style={{ fontSize: 13, color: "var(--color-text)" }}>
                  <span style={{ color: "var(--color-text-muted)" }}>{formatDateTime(h.createdAt)}</span> · <strong>{h.actorName}</strong> {ACTION_LABEL[h.action]}
                  {h.comment && <span style={{ color: "var(--color-text-muted)" }}> — {h.comment}</span>}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}

function waitingFor(doc: ApprovalDetail): string | null {
  const step = doc.steps.find((s) => s.current);
  if (!step) return null;
  return step.role === "TEAM_LEAD" ? `팀장 · ${step.department}` : "관리자";
}

// 결재선 도장 칸: 기안 → 단계별 (결재한 사람·날짜, 승인/반려). 상신 전이면 결재선 대신 안내
function StampLine({ doc }: { doc: ApprovalDetail }) {
  if (doc.steps.length === 0) {
    return (
      <p style={{ ...panelCardStyle, margin: 0, fontSize: 13, color: "var(--color-text-muted)" }}>
        {doc.status === "WITHDRAWN" ? "회수한 문서입니다. 고친 뒤 다시 상신하면 결재선이 새로 정해집니다." : "상신하면 결재선(팀장 → 관리자)이 정해집니다."}
      </p>
    );
  }
  return (
    <ol aria-label="결재선" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", gap: 8, flexWrap: "wrap" }}>
      <li style={stampStyle(false)}>
        <span style={stampHeadStyle}>기안</span>
        <strong style={{ fontSize: 14 }}>{doc.drafterName}</strong>
        <span style={stampDateStyle}>{doc.submittedAt ? formatDate(doc.submittedAt) : ""}</span>
      </li>
      {doc.steps.map((step) => (
        <li key={step.order} aria-label={`${step.order}단계 ${stepLabel(step)}`} style={stampStyle(step.current)}>
          <span style={stampHeadStyle}>
            {stepLabel(step)}
            {step.department && ` · ${step.department}`}
          </span>
          <StampBody step={step} />
        </li>
      ))}
    </ol>
  );
}

function StampBody({ step }: { step: ApprovalStep }) {
  if (!step.decision) {
    return <span style={{ fontSize: 13, color: step.current ? "var(--color-primary)" : "var(--color-text-muted)", fontWeight: 600 }}>{step.current ? "결재 차례" : "대기"}</span>;
  }
  const approved = step.decision === "APPROVED";
  return (
    <>
      <strong style={{ fontSize: 14 }}>{step.deciderName}</strong>
      <span style={{ fontSize: 12, fontWeight: 700, color: approved ? "var(--color-success)" : "var(--color-danger)" }}>{approved ? "승인" : "반려"}</span>
      <span style={stampDateStyle}>{step.decidedAt ? formatDate(step.decidedAt) : ""}</span>
      {step.comment && <span style={{ fontSize: 12, color: "var(--color-text-muted)", whiteSpace: "pre-wrap" }}>{step.comment}</span>}
    </>
  );
}

function stampStyle(current: boolean): CSSProperties {
  return {
    flex: "1 1 140px",
    minWidth: 140,
    display: "flex",
    flexDirection: "column",
    gap: 4,
    padding: "12px 14px",
    borderRadius: 12,
    border: `1px solid ${current ? "var(--color-primary)" : "var(--color-border)"}`,
    backgroundColor: "var(--color-surface)",
  };
}
const stampHeadStyle: CSSProperties = { fontSize: 12, fontWeight: 600, color: "var(--color-text-muted)" };
const stampDateStyle: CSSProperties = { fontSize: 12, color: "var(--color-text-muted)" };
const termStyle: CSSProperties = { color: "var(--color-text-muted)" };
const primaryFill: CSSProperties = { border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)" };
const dangerFill: CSSProperties = { border: "none", backgroundColor: "var(--color-danger)", color: "var(--color-primary-text)" };
