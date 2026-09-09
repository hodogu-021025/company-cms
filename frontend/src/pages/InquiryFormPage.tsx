import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";

interface InquiryFormFields {
  inquirerName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}

const EMPTY_FORM: InquiryFormFields = {
  inquirerName: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
};

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const labelStyle: CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: "var(--color-text-muted)",
  marginBottom: 8,
};

const inputStyle: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: "12px 14px",
  fontSize: 14,
  color: "var(--color-text)",
  backgroundColor: "var(--color-bg)",
  border: "1px solid var(--color-border)",
  borderRadius: 10,
  outline: "none",
  transition: "border-color 0.2s",
};

const requiredMark: CSSProperties = { color: "var(--color-danger)", marginLeft: 2 };

// 로그인 계정의 이름/연락처/이메일을 그대로 사용하도록 고정하는 필드용 스타일(수정 불가 표시).
const readOnlyInputStyle: CSSProperties = {
  ...inputStyle,
  backgroundColor: "var(--color-button-bg)",
  color: "var(--color-text-muted)",
  cursor: "not-allowed",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function InquiryFormPage() {
  const { user } = useAuth();
  const [form, setForm] = useState<InquiryFormFields>(EMPTY_FORM);
  const [files, setFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [inquiryId, setInquiryId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 로그인한 유저는 가입 시 등록한 이름/이메일/연락처를 기본값으로 채워준다.
  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      inquirerName: prev.inquirerName || user.fullName,
      email: prev.email || user.email,
      phone: prev.phone || user.phoneNumber || "",
    }));
  }, [user]);

  function updateField(field: keyof InquiryFormFields, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function addFiles(incoming: FileList | null) {
    if (!incoming || incoming.length === 0) return;
    setError(null);
    // incoming(=input.files)은 input이 살아있는 참조라, 이후에 input.value를 초기화하면
    // 같이 비어버린다. 그 전에 배열로 한 번만 복사해서 그 스냅샷을 계속 사용해야 한다.
    const snapshot = Array.from(incoming);
    const oversized = snapshot.some((file) => file.size > MAX_FILE_SIZE);
    if (oversized) {
      setError("20MB를 초과하는 파일은 첨부할 수 없습니다.");
      return;
    }
    setFiles((prev) => [...prev, ...snapshot]);
  }

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    addFiles(e.dataTransfer.files);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("request", new Blob([JSON.stringify(form)], { type: "application/json" }));
      files.forEach((file) => formData.append("files", file));

      const { inquiryId } = await apiJson<{ inquiryId: number }>("/inquiries", {
        method: "POST",
        body: formData,
      });
      setInquiryId(inquiryId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "문의 등록에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  if (inquiryId !== null) {
    return (
      <div>
        <Header />
        <div style={{ maxWidth: 480, margin: "80px auto", textAlign: "center" }}>
          <h1>문의가 접수되었습니다</h1>
          <p>
            문의 현황은 문의 목록에서 확인할 수 있습니다.
          </p>
          <Link
            to="/inquiries"
            style={{
              display: "inline-block",
              marginTop: 16,
              padding: "10px 24px",
              fontSize: 14,
              fontWeight: 600,
              color: "var(--color-primary-text)",
              backgroundColor: "var(--color-primary)",
              borderRadius: 8,
              textDecoration: "none",
            }}
          >
            목록으로
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Header />
      <form onSubmit={handleSubmit} style={{ maxWidth: 900, margin: "40px auto", padding: "0 16px" }}>
        <h1 style={{ color: "var(--color-text)", marginBottom: 32 }}>문의하기</h1>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 24, marginBottom: 20 }}>
          <div>
            <label htmlFor="inquirerName" style={labelStyle}>
              이름<span style={requiredMark}>*</span>
            </label>
            <input
              id="inquirerName"
              value={form.inquirerName}
              onChange={(e) => updateField("inquirerName", e.target.value)}
              required
              readOnly={!!user}
              style={user ? readOnlyInputStyle : inputStyle}
            />
          </div>

          <div>
            <label htmlFor="phone" style={labelStyle}>
              연락처<span style={requiredMark}>*</span>
            </label>
            <input
              id="phone"
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              placeholder="010-1234-5678"
              required
              readOnly={!!user}
              style={user ? readOnlyInputStyle : inputStyle}
            />
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <label htmlFor="email" style={labelStyle}>
            이메일<span style={requiredMark}>*</span>
          </label>
          <input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => updateField("email", e.target.value)}
            required
            readOnly={!!user}
            style={user ? readOnlyInputStyle : inputStyle}
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label htmlFor="subject" style={labelStyle}>
            제목<span style={requiredMark}>*</span>
          </label>
          <input
            id="subject"
            value={form.subject}
            onChange={(e) => updateField("subject", e.target.value)}
            required
            style={inputStyle}
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label htmlFor="message" style={labelStyle}>
            내용<span style={requiredMark}>*</span>
          </label>
          <textarea
            id="message"
            value={form.message}
            onChange={(e) => updateField("message", e.target.value)}
            required
            rows={10}
            style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
          />
        </div>

        <div style={{ marginBottom: 24 }}>
          <label style={labelStyle}>첨부 파일</label>
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "14px 16px",
              border: `1px ${dragOver ? "solid" : "solid"} ${dragOver ? "var(--color-primary)" : "var(--color-border)"}`,
              borderRadius: 10,
              backgroundColor: dragOver ? "var(--color-button-bg)" : "var(--color-bg)",
              cursor: "pointer",
              transition: "border-color 0.2s, background-color 0.2s",
            }}
          >
            <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>
              첨부할 파일을 업로드하거나 마우스로 끌어다 놓으세요. (20MB 이하의 문서 및 이미지 등록 가능)
            </span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
            style={{ display: "none" }}
          />

          {files.length > 0 && (
            <ul style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
              {files.map((file, index) => (
                <li
                  key={`${file.name}-${index}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 12px",
                    fontSize: 13,
                    color: "var(--color-text)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 8,
                    marginBottom: 6,
                  }}
                >
                  <span>
                    {file.name} ({formatBytes(file.size)})
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--color-danger)",
                      cursor: "pointer",
                      fontSize: 13,
                    }}
                  >
                    삭제
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && <p style={{ color: "var(--color-danger)", fontSize: 13 }}>{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          style={{
            padding: "12px 28px",
            fontSize: 15,
            fontWeight: 600,
            color: "var(--color-primary-text)",
            backgroundColor: "var(--color-primary)",
            border: "none",
            borderRadius: 8,
            cursor: submitting ? "default" : "pointer",
            opacity: submitting ? 0.7 : 1,
          }}
        >
          {submitting ? "등록 중..." : "문의 등록"}
        </button>
      </form>
    </div>
  );
}
