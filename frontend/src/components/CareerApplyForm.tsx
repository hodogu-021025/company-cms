import { useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api/client";
import { RESUME_ACCEPT, RESUME_MAX_BYTES, submitApplication } from "../api/careers";
import type { CareerPosting } from "../data/careerPostings";
import { inputStyle, labelStyle, panelCardStyle } from "../styles/shared";
import { CareerPostingHeader } from "./CareerPostingHeader";
import { CareerPostingMeta } from "./CareerPostingMeta";

// 지원자 정보. 로그인 계정에서 가져와 폼에 잠근 채로 보여준다
export interface Applicant {
  name: string;
  email: string;
  phone: string;
}

// 로그인 계정의 이름/연락처/이메일을 그대로 쓰도록 고정하는 필드 스타일 (문의하기 폼과 같다)
const readOnlyInputStyle: CSSProperties = {
  ...inputStyle,
  backgroundColor: "var(--color-button-bg)",
  color: "var(--color-text-muted)",
  cursor: "not-allowed",
};

// 지원 페이지(/careers/:group/:id/apply)의 폼. 공고는 정해져 있고, 이름·연락처·이메일은 계정 정보로 잠그며 이력서 파일을 받아 접수한다
export function CareerApplyForm({ posting, applicant }: { posting: CareerPosting; applicant: Applicant }) {
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<number | null>(null);

  // 결과를 전화로 안내하므로 계정에 연락처가 있어야 한다 (서버도 같은 이유로 거절한다)
  const phoneMissing = applicant.phone.trim() === "";
  const canSubmit = !phoneMissing && file !== null && !submitting;

  function pickFile(list: FileList | null) {
    const picked = list?.[0] ?? null;
    if (!picked) return;
    if (picked.size > RESUME_MAX_BYTES) {
      setFileError("파일 크기는 20MB를 초과할 수 없습니다.");
      return;
    }
    const ext = picked.name.split(".").pop()?.toLowerCase() ?? "";
    if (!RESUME_ACCEPT.split(",").includes(`.${ext}`)) {
      setFileError("이력서는 pdf, doc, docx, hwp, hwpx, pptx, zip 파일만 받습니다.");
      return;
    }
    setFileError(null);
    setFile(picked);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file || !canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const { applicationId } = await submitApplication({ postingGroup: posting.group, postingId: posting.id, postingTitle: posting.title, message: message.trim() }, file);
      setDoneId(applicationId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "지원서를 접수하지 못했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  if (doneId !== null) {
    return (
      <section aria-label="이력서 제출 완료" className="page-fade-up" style={{ ...panelCardStyle, padding: 0, overflow: "hidden" }}>
        {/* 위쪽: 그려지는 체크 표시와 제목. 공고 상세의 지원 안내 상자와 같은 파란 기운의 배경 */}
        <div style={{ padding: "44px 24px 28px", textAlign: "center", background: "linear-gradient(180deg, color-mix(in srgb, var(--color-primary) 10%, var(--color-surface)), var(--color-surface))" }}>
          <svg className="career-done-check" viewBox="0 0 64 64" width={76} height={76} aria-hidden="true" style={{ display: "block", margin: "0 auto 18px" }}>
            <circle cx="32" cy="32" r="30" fill="color-mix(in srgb, var(--color-primary) 10%, transparent)" stroke="var(--color-primary)" strokeWidth="3" />
            <path d="M20 33 L28 41 L44 24" fill="none" stroke="var(--color-primary)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h2 style={{ margin: "0 0 8px", fontSize: 24, letterSpacing: "-0.01em", color: "var(--color-text)" }}>이력서가 제출되었습니다</h2>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
            적성검사를 통과하면 {posting.title} 지원서가 접수됩니다.
          </p>
        </div>

        <div role="status" style={{ padding: "0 24px 32px", maxWidth: 560, margin: "0 auto" }}>
          {/* 제출 내역과 다음 단계(적성검사) */}
          <dl style={{ margin: 0, padding: "4px 20px", borderRadius: 12, border: "1px solid var(--color-border)", backgroundColor: "var(--color-bg)", fontSize: 14 }}>
            {(
              [
                ["지원 공고", posting.title],
                ["다음 단계", "적성검사 (객관식, 30분, 1회)"],
                ["응시 기한", posting.deadline === null ? "상시 (기한 없음)" : `${posting.deadline.replaceAll("-", ".")}까지`],
                ["결과 안내", applicant.email],
              ] as [string, string][]
            ).map(([label, value], i) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "12px 0", borderTop: i === 0 ? "none" : "1px solid var(--color-border)" }}>
                <dt style={{ color: "var(--color-text-muted)", whiteSpace: "nowrap" }}>{label}</dt>
                <dd style={{ margin: 0, fontWeight: 600, color: "var(--color-text)", textAlign: "right", wordBreak: "keep-all" }}>{value}</dd>
              </div>
            ))}
          </dl>
          {/* 지원한 공고 정보: 공고 상세 상단과 같은 제목·배지·정보 표 (요약과 접수 기간은 뺀다) */}
          <div style={{ marginTop: 28 }}>
            <CareerPostingHeader posting={posting} titleAs="h3" titleSize={22} compact />
          </div>
          <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap", marginTop: 24 }}>
            <Link to={`/careers/applications/${doneId}/test`} style={{ ...primaryButtonStyle, display: "inline-block", padding: "12px 24px", textDecoration: "none" }}>
              적성검사 응시하기
            </Link>
            <Link to="/careers/applications" style={{ ...secondaryButtonStyle, display: "inline-block", padding: "12px 24px", fontSize: 14, textDecoration: "none" }}>
              나중에 (지원현황)
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="지원서 작성" style={{ ...panelCardStyle, padding: "30px 24px" }}>
      <h1 style={{ margin: "0 0 6px", fontSize: 22, color: "var(--color-text)" }}>{posting.title} 지원</h1>
      <div style={{ marginBottom: 8 }}>
        <CareerPostingMeta posting={posting} fontSize={12} />
      </div>
      <p style={{ margin: "0 0 24px", fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
        접수된 정보는 채용 담당자만 열람하며, 결과는 이메일과 지원현황 페이지로 안내드립니다.
      </p>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
          <div>
            <label htmlFor="apply-name" style={labelStyle}>
              이름
            </label>
            <input id="apply-name" value={applicant.name} readOnly style={readOnlyInputStyle} />
          </div>
          <div>
            <label htmlFor="apply-phone" style={labelStyle}>
              연락처
            </label>
            <input id="apply-phone" type="tel" value={applicant.phone} readOnly style={readOnlyInputStyle} />
            {phoneMissing && (
              <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--color-danger)" }}>
                결과를 안내할 연락처가 계정에 없습니다.{" "}
                <Link to="/mypage" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
                  마이페이지에서 연락처 등록
                </Link>
              </p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="apply-email" style={labelStyle}>
            이메일
          </label>
          <input id="apply-email" type="email" value={applicant.email} readOnly style={readOnlyInputStyle} />
        </div>

        <div>
          <label htmlFor="apply-file" style={labelStyle}>
            이력서 파일
          </label>
          <input
            id="apply-file"
            type="file"
            accept={RESUME_ACCEPT}
            onChange={(e) => {
              pickFile(e.target.files);
              // 값을 비워 두어야 같은 파일을 다시 골라도(지운 뒤, 거절된 뒤) change 가 다시 온다
              e.target.value = "";
            }}
            style={{ display: "none" }}
          />
          {/* 파일 상자: 고른 파일 이름을 보여주고 다시 고를 수 있다. 점선 상자라 끌어다 놓는 것도 받는다 */}
          <div
            data-testid="resume-dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pickFile(e.dataTransfer.files);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "12px 14px",
              borderRadius: 10,
              border: `1px dashed ${fileError ? "var(--color-danger)" : dragging ? "var(--color-primary)" : "var(--color-border)"}`,
              backgroundColor: dragging ? "color-mix(in srgb, var(--color-primary) 8%, var(--color-bg))" : "var(--color-bg)",
            }}
          >
            <label htmlFor="apply-file" style={{ ...secondaryButtonStyle, cursor: "pointer" }}>
              {file ? "다른 파일 고르기" : "파일 고르기"}
            </label>
            <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: file ? "var(--color-text)" : "var(--color-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {file ? `${file.name} (${formatBytes(file.size)})` : "끌어다 놓거나 고르세요 · pdf, doc, docx, hwp, hwpx, pptx, zip · 20MB 이하"}
            </span>
            {file && (
              <button type="button" onClick={() => setFile(null)} aria-label="파일 제거" style={{ border: "none", background: "transparent", color: "var(--color-text-muted)", fontSize: 18, cursor: "pointer", lineHeight: 1 }}>
                ×
              </button>
            )}
          </div>
          {fileError && <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--color-danger)" }}>{fileError}</p>}
        </div>

        <div>
          <label htmlFor="apply-message" style={labelStyle}>
            하고 싶은 말 <span style={{ fontWeight: 400, color: "var(--color-text-muted)" }}>(선택)</span>
          </label>
          <textarea id="apply-message" value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={2000} placeholder="포트폴리오 주소, 입사 가능 시기 등" style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }} />
        </div>

        {error && <p style={{ margin: 0, fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <Link to={`/careers/${posting.group}/${posting.id}`} style={{ fontSize: 13, color: "var(--color-primary)", textDecoration: "none", fontWeight: 600 }}>
            ‹ 공고로 돌아가기
          </Link>
          <button type="submit" disabled={!canSubmit} style={{ ...primaryButtonStyle, opacity: canSubmit ? 1 : 0.5, cursor: canSubmit ? "pointer" : "default" }}>
            {submitting ? "접수 중..." : "지원서 제출"}
          </button>
        </div>
      </form>
    </section>
  );
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${bytes}B`;
}

const primaryButtonStyle: CSSProperties = {
  padding: "11px 22px",
  fontSize: 14,
  fontWeight: 700,
  borderRadius: 8,
  border: "none",
  backgroundColor: "var(--color-primary)",
  color: "var(--color-primary-text)",
};

const secondaryButtonStyle: CSSProperties = {
  flexShrink: 0,
  padding: "7px 12px",
  fontSize: 13,
  fontWeight: 600,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  fontFamily: "inherit",
};
