import { useEffect, useState, type CSSProperties } from "react";
import { deleteUnansweredQuestion, fetchUnansweredQuestions, type UnansweredQuestionSummary } from "../../api/chat";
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

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 관리자 전용: 챗봇이 답하지 못한 질문 목록. 같은 질문은 묶어서 횟수를 보여주므로
// 자주 들어오는 질문부터 aiChatKnowledge.ts 에 규칙을 추가하고 "처리 완료"로 지운다.
export function ChatQuestionAdminPage() {
  const [rows, setRows] = useState<UnansweredQuestionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchUnansweredQuestions()
      .then((list) => {
        if (cancelled) return;
        setRows(list);
        setError(null);
      })
      .catch((err) => !cancelled && setError(errorMessage(err, "질문 목록을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  async function resolve(row: UnansweredQuestionSummary) {
    if (!window.confirm(`"${row.sampleQuestion}" 질문 ${row.count}건을 처리 완료로 지울까요?`)) return;
    setBusy(row.normalizedQuestion);
    setError(null);
    try {
      await deleteUnansweredQuestion(row.normalizedQuestion);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err, "질문을 지우지 못했습니다."));
    } finally {
      setBusy(null);
    }
  }

  const total = rows?.reduce((sum, row) => sum + row.count, 0) ?? 0;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <h1 style={{ margin: "0 0 8px", color: "var(--color-text)" }}>챗봇 미응답 질문</h1>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)" }}>
          STAR ChatBot이 답하지 못한 질문입니다. 자주 들어오는 질문부터 답변 규칙을 추가하고, 처리한 질문은 지워 주세요.
          {rows && rows.length > 0 && ` 현재 ${rows.length}종류 · ${total}건.`}
        </p>

        {error && <p style={{ color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}

        {rows === null ? (
          <LogoLoader />
        ) : rows.length === 0 ? (
          <p style={{ fontSize: 14, color: "var(--color-text-muted)" }}>아직 답하지 못한 질문이 없습니다.</p>
        ) : (
          <div style={{ overflowX: "auto", border: "1px solid var(--color-border)", borderRadius: 12 }}>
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
                {rows.map((row) => (
                  <tr key={row.normalizedQuestion} style={{ borderTop: "1px solid var(--color-border)" }}>
                    <td style={{ ...tdStyle, wordBreak: "break-word" }}>{row.sampleQuestion}</td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700 }}>{row.count}</td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{new Date(row.lastAskedAt).toLocaleString()}</td>
                    <td style={{ ...tdStyle, textAlign: "right" }}>
                      <button type="button" disabled={busy === row.normalizedQuestion} onClick={() => void resolve(row)} style={smallButton}>
                        처리 완료
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
