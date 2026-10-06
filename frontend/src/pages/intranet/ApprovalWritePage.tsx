import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  FORM_LABEL,
  MAX_APPROVAL_ATTACHMENTS,
  createApproval,
  deleteApprovalAttachment,
  fetchApproval,
  submitApproval,
  updateApproval,
  uploadApprovalAttachment,
  type ApprovalDetail,
  type ApprovalForm,
  type ApprovalInput,
} from "../../api/approvals";
import { ApiError } from "../../api/client";
import { fetchOrganization } from "../../api/departments";
import { useAuth } from "../../auth/AuthContext";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { formatBytes } from "../../lib/format";
import { inputStyle, labelStyle, panelCardStyle, selectStyle, smallButtonStyle } from "../../styles/shared";

const FORMS: { value: ApprovalForm; description: string }[] = [
  { value: "GENERAL", description: "업무 진행·구매·출장 등을 결재받는 일반 문서" },
  { value: "EXPENSE", description: "쓴 비용을 금액·지출일·거래처와 함께 올리는 문서" },
];
const ACCEPT = ".pdf,.docx,.xlsx,.zip,.png,.jpg,.jpeg";

interface Person {
  id: number;
  name: string;
  department: string;
}

function message(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 기안 작성·수정. 새 문서는 고른 첨부를 들고 있다가 저장 직후 올리고, 수정 화면은 바로 올리고 지운다.
// 상신하면 서버가 결재선(기안자 부서 팀장 → 관리자)을 만든다
export function ApprovalWritePage() {
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [form, setForm] = useState<ApprovalForm>(params.get("form") === "EXPENSE" ? "EXPENSE" : "GENERAL");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState("");
  const [payee, setPayee] = useState("");
  const [ccIds, setCcIds] = useState<number[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [existing, setExisting] = useState<ApprovalDetail["attachments"]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(editId !== null);
  const [busy, setBusy] = useState<"save" | "submit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // 수정: 고칠 수 있는 내 문서만 (상신했거나 남의 문서면 상세로 돌려보낸다)
  useEffect(() => {
    if (editId === null) return;
    let cancelled = false;
    fetchApproval(editId)
      .then((doc) => {
        if (cancelled) return;
        if (!doc.permissions.edit) {
          navigate(`/intranet/approval/${editId}`, { replace: true });
          return;
        }
        setForm(doc.form);
        setTitle(doc.title);
        setContent(doc.content);
        setAmount(doc.amount === null ? "" : doc.amount.toLocaleString("ko-KR"));
        setExpenseDate(doc.expenseDate ?? "");
        setPayee(doc.payee ?? "");
        setCcIds(doc.ccs.map((c) => c.userId));
        setExisting(doc.attachments);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(message(err, "문서를 불러오지 못했습니다."));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editId, navigate]);

  // 참조자 후보: 조직도의 사용 중인 직원 (나는 뺀다)
  useEffect(() => {
    let cancelled = false;
    fetchOrganization()
      .then((org) => {
        if (cancelled) return;
        const list = org.departments.flatMap((d) => d.members.map((m) => ({ id: m.id, name: m.fullName, department: d.name })));
        setPeople(list.filter((p) => p.id !== user?.userId));
      })
      .catch(() => {
        // 조직도를 못 읽으면 참조자 없이도 기안할 수 있다
      });
    return () => {
      cancelled = true;
    };
  }, [user?.userId]);

  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const attachmentCount = existing.length + pendingFiles.length;
  const amountNumber = Number(amount.replace(/\D/g, "")) || 0;

  function input(): ApprovalInput {
    const expense = form === "EXPENSE";
    return {
      form,
      title: title.trim(),
      content: content.trim(),
      amount: expense ? amountNumber : null,
      expenseDate: expense ? expenseDate || null : null,
      payee: expense ? payee.trim() || null : null,
      ccUserIds: ccIds,
    };
  }

  function missing(): string | null {
    if (!title.trim()) return "제목을 입력해주세요.";
    if (form === "EXPENSE") {
      if (amountNumber <= 0) return "지출 금액을 입력해주세요.";
      if (!expenseDate) return "지출일을 입력해주세요.";
      if (!payee.trim()) return "거래처·사용처를 입력해주세요.";
    }
    if (!content.trim()) return "내용을 입력해주세요.";
    return null;
  }

  // 저장(새 문서면 만든 뒤 들고 있던 첨부를 올린다). 저장된 문서 id 를 돌려준다
  async function save(): Promise<number> {
    const doc = editId === null ? await createApproval(input()) : await updateApproval(editId, input());
    for (const file of pendingFiles) {
      await uploadApprovalAttachment(doc.id, file);
    }
    setPendingFiles([]);
    return doc.id;
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    const problem = missing();
    if (problem) return setError(problem);
    setBusy("save");
    setError(null);
    try {
      const savedId = await save();
      navigate(`/intranet/approval/${savedId}`, { replace: editId !== null });
    } catch (err) {
      setError(message(err, "저장하지 못했습니다."));
    } finally {
      setBusy(null);
    }
  }

  async function onSubmit() {
    const problem = missing();
    if (problem) return setError(problem);
    if (!window.confirm("상신하면 결재가 끝날 때까지 고칠 수 없습니다. 결재가 시작되기 전에는 회수할 수 있어요. 상신할까요?")) return;
    setBusy("submit");
    setError(null);
    let savedId: number | null = null;
    try {
      savedId = await save();
      await submitApproval(savedId);
      navigate(`/intranet/approval/${savedId}`, { replace: true });
    } catch (err) {
      setError(message(err, "상신하지 못했습니다."));
      // 저장까지는 됐으면 그 문서의 수정 화면으로 옮겨 다시 상신할 수 있게 한다
      if (savedId !== null && editId === null) navigate(`/intranet/approval/${savedId}/edit`, { replace: true });
    } finally {
      setBusy(null);
    }
  }

  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const picked = Array.from(files).slice(0, Math.max(0, MAX_APPROVAL_ATTACHMENTS - attachmentCount));
    if (fileInput.current) fileInput.current.value = "";
    if (editId === null) {
      setPendingFiles((current) => [...current, ...picked]);
      return;
    }
    setError(null);
    try {
      for (const file of picked) await uploadApprovalAttachment(editId, file);
      const doc = await fetchApproval(editId);
      setExisting(doc.attachments);
    } catch (err) {
      setError(message(err, "첨부파일을 올리지 못했습니다."));
    }
  }

  async function removeExisting(attachmentId: number) {
    setError(null);
    try {
      await deleteApprovalAttachment(attachmentId);
      setExisting((current) => current.filter((a) => a.id !== attachmentId));
    } catch (err) {
      setError(message(err, "첨부파일을 지우지 못했습니다."));
    }
  }

  if (loading) {
    return (
      <div>
        <Header />
        <LogoLoader />
      </div>
    );
  }

  return (
    <div>
      <Header />
      <form onSubmit={onSave} style={{ maxWidth: 860, margin: "0 auto", padding: "40px 24px 56px" }}>
        <h1 style={{ margin: "0 0 20px" }}>{editId === null ? "기안하기" : "기안 수정"}</h1>

        <fieldset style={{ border: "none", padding: 0, margin: "0 0 20px" }}>
          <legend style={labelStyle}>양식</legend>
          <div role="radiogroup" aria-label="양식" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            {FORMS.map((f) => {
              const selected = form === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setForm(f.value)}
                  style={{
                    ...tileStyle,
                    borderColor: selected ? "var(--color-primary)" : "var(--color-border)",
                    boxShadow: selected ? "0 0 0 1px var(--color-primary)" : "none",
                  }}
                >
                  <strong style={{ fontSize: 15, color: selected ? "var(--color-primary)" : "var(--color-text)" }}>{FORM_LABEL[f.value]}</strong>
                  <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{f.description}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div style={{ ...panelCardStyle, display: "flex", flexDirection: "column", gap: 16 }}>
          <label style={fieldStyle}>
            <span style={labelStyle}>제목 *</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} style={inputStyle} />
          </label>

          {form === "EXPENSE" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <label style={fieldStyle}>
                <span style={labelStyle}>지출 금액 (원) *</span>
                <input
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 12);
                    setAmount(digits ? Number(digits).toLocaleString("ko-KR") : "");
                  }}
                  placeholder="0"
                  style={inputStyle}
                />
              </label>
              <label style={fieldStyle}>
                <span style={labelStyle}>지출일 *</span>
                <input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} style={inputStyle} />
              </label>
              <label style={fieldStyle}>
                <span style={labelStyle}>거래처·사용처 *</span>
                <input value={payee} onChange={(e) => setPayee(e.target.value)} maxLength={100} style={inputStyle} />
              </label>
            </div>
          )}

          <label style={fieldStyle}>
            <span style={labelStyle}>내용 *</span>
            <textarea value={content} onChange={(e) => setContent(e.target.value)} maxLength={10000} rows={12} style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit", lineHeight: 1.6 }} />
          </label>

          <div style={fieldStyle}>
            <label htmlFor="approval-cc" style={labelStyle}>
              참조자 (선택, 10명까지)
            </label>
            <select
              id="approval-cc"
              value=""
              disabled={ccIds.length >= 10}
              onChange={(e) => {
                const picked = Number(e.target.value);
                if (picked && !ccIds.includes(picked)) setCcIds([...ccIds, picked]);
              }}
              style={selectStyle}
            >
              <option value="">참조할 직원 고르기</option>
              {people
                .filter((p) => !ccIds.includes(p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.department}
                  </option>
                ))}
            </select>
            {ccIds.length > 0 && (
              <ul aria-label="참조자" style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "flex", flexWrap: "wrap", gap: 6 }}>
                {ccIds.map((ccId) => {
                  const person = byId.get(ccId);
                  const name = person?.name ?? `직원 ${ccId}`;
                  return (
                    <li key={ccId} style={chipStyle}>
                      {name}
                      {person && <span style={{ color: "var(--color-text-muted)" }}> · {person.department}</span>}
                      <button type="button" aria-label={`${name} 참조 빼기`} onClick={() => setCcIds(ccIds.filter((x) => x !== ccId))} style={chipRemoveStyle}>
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div style={fieldStyle}>
            <span style={labelStyle}>
              첨부파일 ({attachmentCount}/{MAX_APPROVAL_ATTACHMENTS})
            </span>
            <div>
              <input ref={fileInput} type="file" multiple accept={ACCEPT} aria-label="첨부파일 고르기" onChange={(e) => void addFiles(e.target.files)} style={{ display: "none" }} />
              <button type="button" onClick={() => fileInput.current?.click()} disabled={attachmentCount >= MAX_APPROVAL_ATTACHMENTS} style={smallButtonStyle}>
                파일 고르기
              </button>
              <span style={{ marginLeft: 8, fontSize: 12, color: "var(--color-text-muted)" }}>PDF·DOCX·XLSX·ZIP·PNG·JPG, 파일당 20MB까지</span>
            </div>
            {(existing.length > 0 || pendingFiles.length > 0) && (
              <ul aria-label="첨부 목록" style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                {existing.map((a) => (
                  <li key={`saved-${a.id}`} style={fileRowStyle}>
                    <span>
                      {a.filename} <span style={{ color: "var(--color-text-muted)" }}>{formatBytes(a.size)}</span>
                    </span>
                    <button type="button" aria-label={`${a.filename} 삭제`} onClick={() => void removeExisting(a.id)} style={{ ...smallButtonStyle, padding: "2px 8px" }}>
                      삭제
                    </button>
                  </li>
                ))}
                {pendingFiles.map((file, index) => (
                  <li key={`pending-${index}`} style={fileRowStyle}>
                    <span>
                      {file.name} <span style={{ color: "var(--color-text-muted)" }}>{formatBytes(file.size)}</span>
                    </span>
                    <button type="button" aria-label={`${file.name} 빼기`} onClick={() => setPendingFiles(pendingFiles.filter((_, i) => i !== index))} style={{ ...smallButtonStyle, padding: "2px 8px" }}>
                      빼기
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p role="note" style={{ margin: 0, fontSize: 12, color: "var(--color-text-muted)" }}>
            결재선은 자동으로 정해집니다: 내 부서 팀장 → 관리자. 팀장·관리자가 기안하거나 부서에 팀장이 없으면 관리자만 결재합니다.
          </p>
        </div>

        {error && (
          <p role="alert" style={{ margin: "12px 0 0", fontSize: 14, color: "var(--color-danger)" }}>
            {error}
          </p>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20, flexWrap: "wrap" }}>
          <Link to={editId === null ? "/intranet/approval?box=DRAFTED" : `/intranet/approval/${editId}`} style={{ ...smallButtonStyle, padding: "10px 16px", fontSize: 14, textDecoration: "none" }}>
            취소
          </Link>
          <button type="submit" disabled={busy !== null} style={{ ...smallButtonStyle, padding: "10px 16px", fontSize: 14 }}>
            {busy === "save" ? "저장 중…" : "임시저장"}
          </button>
          <button
            type="button"
            onClick={() => void onSubmit()}
            disabled={busy !== null}
            style={{ ...smallButtonStyle, padding: "10px 20px", fontSize: 14, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", opacity: busy ? 0.6 : 1 }}
          >
            {busy === "submit" ? "상신 중…" : "상신"}
          </button>
        </div>
      </form>
    </div>
  );
}

const fieldStyle: CSSProperties = { display: "flex", flexDirection: "column", gap: 6 };
const tileStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: 6,
  padding: "14px 16px",
  borderRadius: 12,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  cursor: "pointer",
  textAlign: "left",
  fontFamily: "inherit",
};
const chipStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "4px 6px 4px 10px",
  fontSize: 13,
  borderRadius: 999,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-bg)",
  color: "var(--color-text)",
};
const chipRemoveStyle: CSSProperties = {
  border: "none",
  background: "transparent",
  color: "var(--color-text-muted)",
  cursor: "pointer",
  fontSize: 15,
  lineHeight: 1,
  padding: "0 4px",
};
const fileRowStyle: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 8,
  fontSize: 13,
  color: "var(--color-text)",
};
