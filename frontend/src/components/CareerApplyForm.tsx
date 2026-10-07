import { useState, type CSSProperties, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { RESUME_ACCEPT, RESUME_MAX_BYTES, submitApplication } from "../api/careers";
import { TEST_TIME_LIMIT_MINUTES, testMinutesFor, type CareerPosting } from "../data/careerPostings";
import { inputStyle, labelStyle, panelCardStyle } from "../styles/shared";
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
  const navigate = useNavigate();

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
    // 서버의 파일 이름 칸은 255자
    if (picked.name.length > 255) {
      setFileError("파일 이름이 너무 깁니다. 255자 이내로 바꿔 다시 올려주세요.");
      return;
    }
    setFileError(null);
    setFile(picked);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file || !canSubmit) return;
    // 제출과 동시에 서버에서 타이머가 시작되므로 한 번 확인한다. 마감일 당일에는 자정까지 남은 시간만큼만 풀 수 있다
    const minutes = testMinutesFor(posting);
    const shortened = minutes < TEST_TIME_LIMIT_MINUTES ? ` 오늘이 접수 마감일이라 자정까지 남은 ${minutes}분만 응시할 수 있습니다.` : "";
    if (!window.confirm(`제출하면 ${minutes}분 간의 적성 검사가 진행됩니다.${shortened} 해당 공고의 채용 기간 내에 한번만 가능합니다. 제출하시겠습니까?`)) return;
    setSubmitting(true);
    setError(null);
    try {
      const { applicationId } = await submitApplication({ postingGroup: posting.group, postingId: posting.id, postingTitle: posting.title, message: message.trim() }, file);
      // 이력서만 저장된 상태라 곧장 적성검사로 보낸다. 뒤로 가기로 폼에 돌아와 다시 내지 않도록 기록을 바꿔 끼운다
      navigate(`/careers/applications/${applicationId}/test`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "지원서를 접수하지 못했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section aria-label="지원서 작성" style={{ ...panelCardStyle, padding: "30px 24px" }}>
      <h1 style={{ margin: "0 0 6px", fontSize: 22, color: "var(--color-text)" }}>{posting.title} 지원</h1>
      <div style={{ marginBottom: 8 }}>
        <CareerPostingMeta posting={posting} fontSize={12} />
      </div>
      <p style={{ margin: "0 0 24px", fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
        제출 버튼을 누르는 순간 적성검사(객관식, {TEST_TIME_LIMIT_MINUTES}분)가 시작되며, 필수 문항을 모두 맞혀야 지원서가 최종 제출됩니다. 검사는 한 번만 응시할 수 있으니 시간을 내어 진행해 주세요. 접수된 정보는 채용 담당자만 열람하며, 결과는 이메일과 지원현황 페이지로 안내드립니다.
      </p>
      {testMinutesFor(posting) < TEST_TIME_LIMIT_MINUTES && (
        <p role="note" style={{ margin: "-12px 0 24px", fontSize: 14, fontWeight: 600, color: "var(--color-warning)", wordBreak: "keep-all" }}>
          오늘이 접수 마감일이라 지금 제출하면 자정까지 남은 {testMinutesFor(posting)}분 동안만 적성검사를 풀 수 있습니다.
        </p>
      )}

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
            {submitting ? "올리는 중..." : "제출하고 적성검사 시작"}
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
