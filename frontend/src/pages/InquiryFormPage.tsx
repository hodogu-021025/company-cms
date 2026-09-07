import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { Header } from "../components/Header";

interface InquiryCreateRequest {
  inquirerName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}

const EMPTY_FORM: InquiryCreateRequest = {
  inquirerName: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
};

export function InquiryFormPage() {
  const [form, setForm] = useState<InquiryCreateRequest>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [inquiryId, setInquiryId] = useState<number | null>(null);

  function updateField(field: keyof InquiryCreateRequest, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      // phone은 필수 항목이 아니라 빈 문자열이면 그냥 보내지 않는다.
      const { inquiryId } = await apiJson<{ inquiryId: number }>("/inquiries", {
        method: "POST",
        body: JSON.stringify({ ...form, phone: form.phone || null }),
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
            문의번호는 <strong>{inquiryId}</strong>입니다. 답변은 입력하신 이메일로 안내드립니다.
          </p>
          <Link to="/">목록으로</Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Header />
      <form onSubmit={handleSubmit} style={{ maxWidth: 480, margin: "40px auto" }}>
        <h1>문의하기</h1>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="inquirerName">이름 *</label>
          <input
            id="inquirerName"
            value={form.inquirerName}
            onChange={(e) => updateField("inquirerName", e.target.value)}
            required
            style={{ display: "block", width: "100%" }}
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="email">이메일 *</label>
          <input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => updateField("email", e.target.value)}
            required
            style={{ display: "block", width: "100%" }}
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="phone">연락처</label>
          <input
            id="phone"
            value={form.phone}
            onChange={(e) => updateField("phone", e.target.value)}
            placeholder="010-1234-5678"
            style={{ display: "block", width: "100%" }}
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="subject">제목 *</label>
          <input
            id="subject"
            value={form.subject}
            onChange={(e) => updateField("subject", e.target.value)}
            required
            style={{ display: "block", width: "100%" }}
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="message">내용 *</label>
          <textarea
            id="message"
            value={form.message}
            onChange={(e) => updateField("message", e.target.value)}
            required
            rows={6}
            style={{ display: "block", width: "100%" }}
          />
        </div>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}

        <button type="submit" disabled={submitting}>
          {submitting ? "등록 중..." : "문의 등록"}
        </button>
      </form>
    </div>
  );
}
