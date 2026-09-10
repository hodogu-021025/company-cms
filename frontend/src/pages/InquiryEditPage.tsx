import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import type { InquiryDetailResponse } from "../api/types";
import { Header } from "../components/Header";

import { LogoLoader } from "../components/LogoLoader";
interface InquiryEditFields {
  inquirerName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}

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

export function InquiryEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [form, setForm] = useState<InquiryEditFields | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiJson<InquiryDetailResponse>(`/inquiries/${id}`)
      .then((inquiry) => {
        if (!inquiry.isOwner) {
          setLoadError("본인이 등록한 문의만 수정할 수 있습니다.");
          return;
        }
        setForm({
          inquirerName: inquiry.inquirerName,
          email: inquiry.email,
          phone: inquiry.phone ?? "",
          subject: inquiry.subject,
          message: inquiry.message,
        });
      })
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "문의를 불러오지 못했습니다."));
  }, [id]);

  function updateField(field: keyof InquiryEditFields, value: string) {
    setForm((prev) => (prev ? { ...prev, [field]: value } : prev));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id || !form) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      await apiJson<void>(`/inquiries/${id}`, {
        method: "PUT",
        body: JSON.stringify(form),
      });
      navigate(`/inquiries/${id}`);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "문의 수정에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 900, margin: "40px auto", padding: "0 16px" }}>
        <Link
          to={id ? `/inquiries/${id}` : "/inquiries/history"}
          style={{ display: "inline-block", marginBottom: 16, fontSize: 13, color: "var(--color-text-muted)", textDecoration: "none" }}
        >
          ← 상세로
        </Link>

        {loadError && <p style={{ color: "var(--color-danger)" }}>{loadError}</p>}
        {!form && !loadError && <LogoLoader />}

        {form && (
          <form onSubmit={handleSubmit}>
            <h1 style={{ color: "var(--color-text)", marginBottom: 32 }}>문의 수정</h1>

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
                  style={inputStyle}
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
                  style={inputStyle}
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
                style={inputStyle}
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

            {submitError && <p style={{ color: "var(--color-danger)", fontSize: 13 }}>{submitError}</p>}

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
              {submitting ? "저장 중..." : "저장"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
