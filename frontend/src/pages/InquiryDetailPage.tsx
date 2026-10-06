import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, apiJson, downloadFile } from "../api/client";
import { isEmployee, type InquiryDetailResponse } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { INQUIRY_STATUS_COLOR, INQUIRY_STATUS_LABEL } from "../data/inquiryStatus";
import { formatBytes, formatDate } from "../lib/format";
import { panelCardStyle } from "../styles/shared";

import { LogoLoader } from "../components/LogoLoader";

export function InquiryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { loading: authLoading, user } = useAuth();
  const [inquiry, setInquiry] = useState<InquiryDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [answerContent, setAnswerContent] = useState("");
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [answerError, setAnswerError] = useState<string | null>(null);

  // 로그인 세션 복원(useAuth의 refresh)이 끝나기 전에 요청을 보내면 accessToken이 아직 없어
  // 비로그인 취급을 받아 본인 문의도 "비공개"로 가려져 내려오므로, 로그인 확인이 끝난 뒤 요청한다.
  useEffect(() => {
    if (!id || authLoading) return;
    apiJson<InquiryDetailResponse>(`/inquiries/${id}`)
      .then(setInquiry)
      .catch((err) => setError(err instanceof ApiError ? err.message : "문의를 불러오지 못했습니다."));
  }, [id, authLoading]);

  async function handleAnswerSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setAnswerError(null);
    setSubmittingAnswer(true);
    try {
      await apiJson<void>(`/inquiries/${id}/answers`, {
        method: "POST",
        body: JSON.stringify({ answerContent }),
      });
      setAnswerContent("");
      const updated = await apiJson<InquiryDetailResponse>(`/inquiries/${id}`);
      setInquiry(updated);
    } catch (err) {
      setAnswerError(err instanceof ApiError ? err.message : "답변 등록에 실패했습니다.");
    } finally {
      setSubmittingAnswer(false);
    }
  }

  async function handleDownload(attachmentId: number, filename: string) {
    try {
      await downloadFile(`/inquiry-attachments/${attachmentId}/download`, filename);
    } catch (err) {
      // 권한 없음(403)과 파일 없음(404)을 구분해서 서버 메시지를 그대로 보여준다
      setError(err instanceof ApiError ? err.message : "파일을 다운로드하지 못했습니다.");
    }
  }

  // 돌아갈 목록: 고객은 내 문의, 직원·관리자는 문의 관리 (전체 공개 목록은 없다)
  const backPath = inquiry?.isOwner ? "/inquiries/history" : isEmployee(user) ? "/admin/inquiries" : "/inquiries";

  async function handleDelete() {
    if (!id || !inquiry) return;
    if (!window.confirm("이 문의를 삭제하시겠습니까? 삭제하면 되돌릴 수 없습니다.")) return;
    setDeleting(true);
    try {
      await apiJson<void>(`/inquiries/${id}`, { method: "DELETE" });
      navigate(backPath);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "문의를 삭제하지 못했습니다.");
      setDeleting(false);
    }
  }

  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px" }}>
        <Link
          to={backPath}
          style={{ display: "inline-block", marginBottom: 16, fontSize: 13, color: "var(--color-text-muted)", textDecoration: "none" }}
        >
          ← 목록으로
        </Link>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {!inquiry && !error && <LogoLoader />}

        {inquiry && (
          <div style={panelCardStyle}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
              <h1 style={{ margin: 0, fontSize: 20, color: "var(--color-text)" }}>
                {/* 직원·관리자는 문의를 번호로 식별할 수 있게 제목 앞에 번호를 붙인다 */}
                {isEmployee(user) && (
                  <span style={{ marginRight: 8, fontSize: 14, fontWeight: 600, color: "var(--color-text-muted)", fontVariantNumeric: "tabular-nums" }}>
                    #{inquiry.id}
                  </span>
                )}
                {inquiry.subject}
              </h1>
              <span style={{ fontSize: 12, fontWeight: 700, color: INQUIRY_STATUS_COLOR[inquiry.status] }}>
                {INQUIRY_STATUS_LABEL[inquiry.status]}
              </span>
            </div>

            <div style={{ fontSize: 13, color: "var(--color-text-muted)", marginBottom: 8 }}>
              {inquiry.inquirerName} · {inquiry.email} · {inquiry.phone ?? "-"} ·{" "}
              {formatDate(inquiry.createdAt)}
            </div>

            {(inquiry.isOwner || inquiry.canDelete) && (
              <div style={{ display: "flex", gap: 12, marginBottom: 20 }}>
                {/* 처리 완료된 문의는 작성자 본인도 더 이상 수정할 수 없다(백엔드도 동일하게 막음). */}
                {inquiry.isOwner && inquiry.status === "PENDING" && (
                  <Link
                    to={`/inquiries/${inquiry.id}/edit`}
                    style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}
                  >
                    수정
                  </Link>
                )}
                {inquiry.canDelete && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deleting}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      fontSize: 13,
                      fontWeight: 600,
                      color: "var(--color-danger)",
                      cursor: deleting ? "default" : "pointer",
                    }}
                  >
                    {deleting ? <LogoLoader inline label="삭제 중" /> : "삭제"}
                  </button>
                )}
              </div>
            )}

            <p style={{ whiteSpace: "pre-wrap", color: "var(--color-text)", lineHeight: 1.6, margin: "0 0 24px" }}>
              {inquiry.message}
            </p>

            {inquiry.attachments.length > 0 && (
              <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: 16, marginBottom: 24 }}>
                <h2 style={{ fontSize: 14, margin: "0 0 10px", color: "var(--color-text)" }}>첨부파일</h2>
                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {inquiry.attachments.map((attachment) => (
                    <li key={attachment.id} style={{ padding: "4px 0" }}>
                      <button
                        type="button"
                        onClick={() => handleDownload(attachment.id, attachment.originalFilename)}
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          color: "var(--color-primary)",
                          fontSize: 13,
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                      >
                        {attachment.originalFilename} ({formatBytes(attachment.fileSize)})
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(inquiry.answers.length > 0 || isEmployee(user)) && (
              <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: 16 }}>
                <h2 style={{ fontSize: 14, margin: "0 0 10px", color: "var(--color-text)" }}>답변</h2>
                {inquiry.answers.map((answer) => (
                  <div key={answer.id} style={{ marginBottom: 12 }}>
                    <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginBottom: 4 }}>
                      {answer.authorName} · {formatDate(answer.answeredAt)}
                    </div>
                    <p style={{ whiteSpace: "pre-wrap", color: "var(--color-text)", lineHeight: 1.6, margin: 0 }}>
                      {answer.answerContent}
                    </p>
                  </div>
                ))}

                {isEmployee(user) && (
                  <form onSubmit={handleAnswerSubmit} style={{ marginTop: 16 }}>
                    <textarea
                      value={answerContent}
                      onChange={(e) => setAnswerContent(e.target.value)}
                      required
                      maxLength={5000}
                      rows={4}
                      placeholder="답변을 입력하세요."
                      style={{
                        display: "block",
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "10px 12px",
                        fontSize: 13,
                        color: "var(--color-text)",
                        backgroundColor: "var(--color-bg)",
                        border: "1px solid var(--color-border)",
                        borderRadius: 8,
                        outline: "none",
                        resize: "vertical",
                        fontFamily: "inherit",
                      }}
                    />
                    {answerError && (
                      <p style={{ color: "var(--color-danger)", fontSize: 13, margin: "8px 0 0" }}>{answerError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={submittingAnswer}
                      style={{
                        marginTop: 10,
                        padding: "8px 20px",
                        fontSize: 13,
                        fontWeight: 600,
                        color: "var(--color-primary-text)",
                        backgroundColor: "var(--color-primary)",
                        border: "none",
                        borderRadius: 8,
                        cursor: submittingAnswer ? "default" : "pointer",
                        opacity: submittingAnswer ? 0.7 : 1,
                      }}
                    >
                      {submittingAnswer ? <LogoLoader inline label="등록 중" /> : "답변 등록"}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
