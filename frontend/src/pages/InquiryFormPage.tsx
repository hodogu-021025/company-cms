import { useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AttachmentDropzone } from "../components/AttachmentDropzone";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { labelStyle as sharedLabelStyle, largeInputStyle } from "../styles/shared";

// 문의 하나에 붙일 수 있는 첨부 수 (서버 InquiryService.MAX_ATTACHMENTS 와 같다)
const MAX_INQUIRY_ATTACHMENTS = 5;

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


const labelStyle: CSSProperties = { ...sharedLabelStyle, marginBottom: 8 };
const inputStyle = largeInputStyle;

const requiredMark: CSSProperties = { color: "var(--color-danger)", marginLeft: 2 };

// 로그인 계정의 이름/연락처/이메일을 그대로 사용하도록 고정하는 필드용 스타일(수정 불가 표시).
const readOnlyInputStyle: CSSProperties = {
  ...inputStyle,
  backgroundColor: "var(--color-button-bg)",
  color: "var(--color-text-muted)",
  cursor: "not-allowed",
};


export function InquiryFormPage() {
  const { user } = useAuth();
  // 이 페이지는 RequireAuth 안에 있어 마운트 시점에 user가 항상 준비돼 있으므로, 가입 시 등록한
  // 이름/이메일/연락처를 effect로 나중에 채우지 않고 초기 상태에서 바로 넣는다.
  const [form, setForm] = useState<InquiryFormFields>(() =>
    user
      ? { ...EMPTY_FORM, inquirerName: user.fullName, email: user.email, phone: user.phoneNumber ?? "" }
      : EMPTY_FORM,
  );
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [inquiryId, setInquiryId] = useState<number | null>(null);

  function updateField(field: keyof InquiryFormFields, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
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
      <form onSubmit={handleSubmit} style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <h1 style={{ color: "var(--color-text)", marginBottom: 32 }}>문의하기</h1>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 24, marginBottom: 20 }}>
          <div>
            <label htmlFor="inquirerName" style={labelStyle}>
              이름<span style={requiredMark}>*</span>
            </label>
            <input
              id="inquirerName"
            maxLength={50}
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
            maxLength={30}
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
            maxLength={100}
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
            maxLength={200}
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
            maxLength={5000}
            value={form.message}
            onChange={(e) => updateField("message", e.target.value)}
            required
            rows={10}
            style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
          />
        </div>

        <AttachmentDropzone
          items={files.map((file, index) => ({ key: `${file.name}-${index}`, name: file.name, size: file.size }))}
          onAdd={(added) => {
            // 문의 하나에 5개까지 (서버도 같은 수로 거절한다). 넘치면 남은 자리만큼만 받는다
            const room = Math.max(0, MAX_INQUIRY_ATTACHMENTS - files.length);
            setError(added.length > room ? `첨부파일은 ${MAX_INQUIRY_ATTACHMENTS}개까지 올릴 수 있습니다.` : null);
            setFiles((prev) => [...prev, ...added.slice(0, room)]);
          }}
          onRemove={(item) => setFiles((prev) => prev.filter((file, index) => `${file.name}-${index}` !== item.key))}
          onError={setError}
          disabled={submitting}
        />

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
          {submitting ? <LogoLoader inline label="등록 중" /> : "문의 등록"}
        </button>
      </form>
    </div>
  );
}
