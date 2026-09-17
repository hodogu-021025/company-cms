import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { formatDateTime } from "../../lib/format";
import {
  createChatRule,
  deleteChatRule,
  deleteUnansweredQuestion,
  fetchAdminChatRules,
  fetchUnansweredQuestions,
  updateChatRule,
  type ChatFaqRule,
  type ChatFaqRuleInput,
  type UnansweredQuestionSummary,
} from "../../api/chat";
import { ApiError } from "../../api/client";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";

const thStyle: CSSProperties = { padding: "10px 12px", fontSize: 13, fontWeight: 600, color: "var(--color-text-muted)", textAlign: "left", whiteSpace: "nowrap" };
const tdStyle: CSSProperties = { padding: "10px 12px", fontSize: 13, color: "var(--color-text)", verticalAlign: "middle" };
const smallButton: CSSProperties = {
  padding: "4px 10px",
  fontSize: 12,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  cursor: "pointer",
  whiteSpace: "nowrap",
};
const primaryButton: CSSProperties = { ...smallButton, border: "1px solid var(--color-primary)", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)" };
const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 10px",
  fontSize: 13,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-bg)",
  color: "var(--color-text)",
  fontFamily: "inherit",
};
const tableWrap: CSSProperties = { overflowX: "auto", border: "1px solid var(--color-border)", borderRadius: 12 };
const sectionTitle: CSSProperties = { margin: "0 0 6px", fontSize: 20, color: "var(--color-text)" };
const sectionHelp: CSSProperties = { margin: "0 0 16px", fontSize: 14, color: "var(--color-text-muted)" };

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 폼이 열린 상태: 새 규칙(미응답 질문에서 시작할 수도 있음) 또는 기존 규칙 수정
type FormState = { mode: "create"; keywords: string; resolveQuestion?: string } | { mode: "edit"; rule: ChatFaqRule };

// 관리자 전용 챗봇 관리.
//  - 미응답 질문: 챗봇이 답하지 못한 질문을 같은 질문끼리 묶어 횟수순으로 보여준다. "답변 만들기"를 누르면
//    그 질문이 키워드로 채워진 폼이 열리고, 저장하면 질문 묶음이 함께 지워진다.
//  - 답변 규칙: 관리자가 등록한 규칙. 배포 없이 챗봇이 바로 읽는다(위젯을 열 때 /api/chat/rules 로 받는다).
export function ChatQuestionAdminPage() {
  const [questions, setQuestions] = useState<UnansweredQuestionSummary[] | null>(null);
  const [rules, setRules] = useState<ChatFaqRule[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchUnansweredQuestions(), fetchAdminChatRules()])
      .then(([questionList, ruleList]) => {
        if (cancelled) return;
        setQuestions(questionList);
        setRules(ruleList);
        setError(null);
      })
      .catch((err) => !cancelled && setError(errorMessage(err, "챗봇 관리 정보를 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  async function run(key: string, action: () => Promise<unknown>, fallback: string) {
    setBusy(key);
    setError(null);
    try {
      await action();
      reload();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setBusy(null);
    }
  }

  function resolveQuestion(row: UnansweredQuestionSummary) {
    if (!window.confirm(`"${row.sampleQuestion}" 질문 ${row.count}건을 답변 없이 지울까요?`)) return;
    void run(`q:${row.normalizedQuestion}`, () => deleteUnansweredQuestion(row.normalizedQuestion), "질문을 지우지 못했습니다.");
  }

  function toggleActive(rule: ChatFaqRule) {
    void run(`r:${rule.id}`, () => updateChatRule(rule.id, { ...toInput(rule), active: !rule.active }), "규칙을 변경하지 못했습니다.");
  }

  function removeRule(rule: ChatFaqRule) {
    if (!window.confirm(`"${rule.keywords.join(", ")}" 규칙을 삭제할까요?`)) return;
    void run(`r:${rule.id}`, () => deleteChatRule(rule.id), "규칙을 삭제하지 못했습니다.");
  }

  const totalQuestions = questions?.reduce((sum, row) => sum + row.count, 0) ?? 0;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px", display: "flex", flexDirection: "column", gap: 40 }}>
        <div>
          <h1 style={{ margin: "0 0 8px", color: "var(--color-text)" }}>챗봇 관리</h1>
          <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>
            STAR ChatBot이 답하지 못한 질문을 보고 답변 규칙을 등록합니다. 등록한 규칙은 배포 없이 바로 챗봇에 반영됩니다.
          </p>
        </div>

        {error && <p style={{ margin: 0, color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}

        {form && (
          <RuleForm
            key={form.mode === "edit" ? `edit-${form.rule.id}` : `create-${form.keywords}`}
            state={form}
            onSaved={() => {
              setForm(null);
              reload();
            }}
            onCancel={() => setForm(null)}
          />
        )}

        {questions === null || rules === null ? (
          <LogoLoader />
        ) : (
          <>
            <section>
              <h2 style={sectionTitle}>미응답 질문</h2>
              <p style={sectionHelp}>
                자주 들어온 질문부터 "답변 만들기"로 규칙을 등록하세요. 답이 필요 없는 질문은 "지우기"로 정리합니다.
                {questions.length > 0 && ` 현재 ${questions.length}종류 · ${totalQuestions}건.`}
              </p>
              {questions.length === 0 ? (
                <p style={{ fontSize: 14, color: "var(--color-text-muted)" }}>아직 답하지 못한 질문이 없습니다.</p>
              ) : (
                <div style={tableWrap}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ backgroundColor: "var(--color-button-bg)" }}>
                        <th style={thStyle}>질문</th>
                        <th style={{ ...thStyle, textAlign: "right" }}>횟수</th>
                        <th style={thStyle}>마지막 질문</th>
                        <th style={thStyle} />
                      </tr>
                    </thead>
                    <tbody>
                      {questions.map((row) => {
                        const rowBusy = busy === `q:${row.normalizedQuestion}`;
                        return (
                          <tr key={row.normalizedQuestion} style={{ borderTop: "1px solid var(--color-border)" }}>
                            <td style={{ ...tdStyle, wordBreak: "break-word" }}>{row.sampleQuestion}</td>
                            <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700 }}>{row.count}</td>
                            <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{formatDateTime(row.lastAskedAt)}</td>
                            <td style={{ ...tdStyle, textAlign: "right" }}>
                              <span style={{ display: "inline-flex", gap: 6, justifyContent: "flex-end" }}>
                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={() => setForm({ mode: "create", keywords: row.sampleQuestion, resolveQuestion: row.normalizedQuestion })}
                                  style={primaryButton}
                                >
                                  답변 만들기
                                </button>
                                <button type="button" disabled={rowBusy} onClick={() => resolveQuestion(row)} style={smallButton}>
                                  지우기
                                </button>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <h2 style={sectionTitle}>답변 규칙</h2>
                <button type="button" onClick={() => setForm({ mode: "create", keywords: "" })} style={{ ...primaryButton, padding: "8px 14px", fontSize: 13 }}>
                  + 규칙 추가
                </button>
              </div>
              <p style={sectionHelp}>질문에 키워드 중 하나라도 들어 있으면 이 답변으로 응답합니다. 요금제·기능처럼 코드에 내장된 답변보다 먼저 검사됩니다.</p>
              {rules.length === 0 ? (
                <p style={{ fontSize: 14, color: "var(--color-text-muted)" }}>등록된 규칙이 없습니다.</p>
              ) : (
                <div style={tableWrap}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ backgroundColor: "var(--color-button-bg)" }}>
                        <th style={thStyle}>키워드</th>
                        <th style={thStyle}>답변</th>
                        <th style={thStyle}>링크</th>
                        <th style={thStyle}>상태</th>
                        <th style={thStyle} />
                      </tr>
                    </thead>
                    <tbody>
                      {rules.map((rule) => {
                        const rowBusy = busy === `r:${rule.id}`;
                        return (
                          <tr key={rule.id} style={{ borderTop: "1px solid var(--color-border)", opacity: rule.active ? 1 : 0.55 }}>
                            <td style={tdStyle}>
                              <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
                                {rule.keywords.map((keyword) => (
                                  <span key={keyword} style={{ padding: "2px 8px", fontSize: 11, fontWeight: 600, borderRadius: 999, border: "1px solid var(--color-border)" }}>
                                    {keyword}
                                  </span>
                                ))}
                              </span>
                            </td>
                            <td style={{ ...tdStyle, whiteSpace: "pre-wrap", wordBreak: "break-word", maxWidth: 420 }}>{rule.answer}</td>
                            <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{rule.linkLabel && rule.linkTo ? `${rule.linkLabel} (${rule.linkTo})` : "-"}</td>
                            <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{rule.active ? "사용 중" : "꺼짐"}</td>
                            <td style={{ ...tdStyle, textAlign: "right" }}>
                              <span style={{ display: "inline-flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                                <button type="button" disabled={rowBusy} onClick={() => setForm({ mode: "edit", rule })} style={smallButton}>
                                  수정
                                </button>
                                <button type="button" disabled={rowBusy} onClick={() => toggleActive(rule)} style={smallButton}>
                                  {rule.active ? "끄기" : "켜기"}
                                </button>
                                <button type="button" disabled={rowBusy} onClick={() => removeRule(rule)} style={{ ...smallButton, borderColor: "var(--color-danger)", color: "var(--color-danger)" }}>
                                  삭제
                                </button>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function toInput(rule: ChatFaqRule): ChatFaqRuleInput {
  return { keywords: rule.keywords, answer: rule.answer, linkLabel: rule.linkLabel ?? "", linkTo: rule.linkTo ?? "", active: rule.active };
}

function splitKeywords(text: string): string[] {
  return [...new Set(text.split(/[,\n]/).map((k) => k.trim()).filter(Boolean))];
}

// 규칙 등록/수정 폼. 미응답 질문에서 열렸으면 질문 문장이 키워드 칸에 미리 들어 있으니 핵심 단어만 남기면 된다.
function RuleForm({ state, onSaved, onCancel }: { state: FormState; onSaved: () => void; onCancel: () => void }) {
  const initial = state.mode === "edit" ? toInput(state.rule) : { keywords: [state.keywords], answer: "", linkLabel: "", linkTo: "", active: true };
  const [keywords, setKeywords] = useState(initial.keywords.join(", "));
  const [answer, setAnswer] = useState(initial.answer);
  const [linkLabel, setLinkLabel] = useState(initial.linkLabel ?? "");
  const [linkTo, setLinkTo] = useState(initial.linkTo ?? "");
  const [active, setActive] = useState(initial.active ?? true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const keywordList = splitKeywords(keywords);
    if (keywordList.length === 0) {
      setError("키워드를 하나 이상 입력하세요.");
      return;
    }
    if (!answer.trim()) {
      setError("답변을 입력하세요.");
      return;
    }
    if ((linkLabel.trim() === "") !== (linkTo.trim() === "")) {
      setError("링크는 이름과 주소를 함께 입력하세요.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const input: ChatFaqRuleInput = { keywords: keywordList, answer: answer.trim(), linkLabel: linkLabel.trim(), linkTo: linkTo.trim(), active };
    try {
      if (state.mode === "edit") await updateChatRule(state.rule.id, input);
      else await createChatRule({ ...input, resolveQuestion: state.resolveQuestion });
      onSaved();
    } catch (err) {
      setError(errorMessage(err, "규칙을 저장하지 못했습니다."));
    } finally {
      setSubmitting(false);
    }
  }

  const label = (text: string, hint?: string) => (
    <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
      {text}
      {hint && <span style={{ marginLeft: 6, opacity: 0.8 }}>{hint}</span>}
    </span>
  );

  return (
    <form onSubmit={submit} style={{ padding: 20, borderRadius: 12, border: "1px solid var(--color-primary)", backgroundColor: "var(--color-surface)", display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 15, color: "var(--color-text)" }}>{state.mode === "edit" ? "답변 규칙 수정" : "답변 규칙 추가"}</div>
      {state.mode === "create" && state.resolveQuestion && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-muted)" }}>저장하면 이 질문 묶음은 미응답 목록에서 사라집니다.</p>
      )}
      <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {label("키워드", "쉼표로 구분. 질문에 이 중 하나라도 들어 있으면 답합니다 (예: 세금계산서, 계산서, 영수증)")}
        <input value={keywords} onChange={(e) => setKeywords(e.target.value)} style={inputStyle} required />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {label("답변")}
        <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} maxLength={2000} style={{ ...inputStyle, resize: "vertical" }} required />
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 12 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {label("링크 이름", "선택")}
          <input value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} placeholder="예: 마이페이지" maxLength={50} style={inputStyle} />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {label("링크 주소", "선택, 사이트 안 경로")}
          <input value={linkTo} onChange={(e) => setLinkTo(e.target.value)} placeholder="예: /mypage" maxLength={200} style={inputStyle} />
        </label>
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--color-text)" }}>
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        사용 중 (끄면 챗봇이 이 규칙을 무시합니다)
      </label>
      {error && <p style={{ margin: 0, color: "var(--color-danger)", fontSize: 13 }}>{error}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" onClick={onCancel} disabled={submitting} style={smallButton}>
          취소
        </button>
        <button type="submit" disabled={submitting} style={primaryButton}>
          {submitting ? <LogoLoader inline label="저장 중" /> : "저장"}
        </button>
      </div>
    </form>
  );
}
