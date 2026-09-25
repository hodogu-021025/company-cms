import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { TEST_FAIL_REASON_LABEL, fetchTest, startTest, submitTest, type AptitudeTest } from "../api/careers";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { panelCardStyle } from "../styles/shared";

// 적성검사 (/careers/applications/:id/test). 로그인 필요, 본인 지원서만.
//  안내 → 시작(30분 타이머가 서버에서 시작) → 문항 풀이 → 제출 → 결과. 시간이 다 되면 저절로 제출한다.
//  고른 답은 새로고침에 대비해 이 탭(sessionStorage)에 잠시 둔다. 채점·시간 판정은 서버가 한다
export function AptitudeTestPage() {
  const { id } = useParams();
  const applicationId = Number(id);
  const [test, setTest] = useState<AptitudeTest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>(() => readSaved(applicationId));

  useEffect(() => {
    let cancelled = false;
    fetchTest(applicationId)
      .then((view) => !cancelled && setTest(view))
      .catch((err) => !cancelled && setError(message(err, "적성검사를 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [applicationId]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey(applicationId), JSON.stringify(answers));
    } catch {
      // 저장이 막힌 환경에서는 새로고침 때 답이 사라질 뿐이다
    }
  }, [applicationId, answers]);

  async function begin() {
    if (!window.confirm("검사를 시작하면 30분 타이머가 바로 시작되고 멈추지 않습니다.\n다시 응시할 수 없습니다. 시작할까요?")) return;
    setBusy(true);
    setError(null);
    try {
      setTest(await startTest(applicationId));
    } catch (err) {
      setError(message(err, "검사를 시작하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  }

  // 시간이 다 됐을 때는 묻지 않고 바로 낸다
  const submit = useCallback(
    async (auto: boolean) => {
      if (!test?.questions) return;
      const unanswered = test.questions.filter((q) => answers[q.id] === undefined).length;
      if (!auto && !window.confirm(unanswered > 0 ? `답하지 않은 문항이 ${unanswered}개 있습니다. 그대로 제출할까요?` : "제출하면 고칠 수 없습니다. 제출할까요?")) return;
      setBusy(true);
      setError(null);
      try {
        const result = await submitTest(applicationId, answers);
        setTest(result);
        try {
          sessionStorage.removeItem(storageKey(applicationId));
        } catch {
          // 무시
        }
      } catch (err) {
        setError(message(err, "답안을 제출하지 못했습니다. 다시 눌러 주세요."));
      } finally {
        setBusy(false);
      }
    },
    [applicationId, answers, test],
  );

  return (
    <div>
      <Header />
      <div className="page-fade-up" style={{ maxWidth: 800, margin: "0 auto", padding: "40px 24px", minHeight: "calc(100vh - 73px)" }}>
        <Link to="/careers/applications" style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
          ‹ 지원현황
        </Link>
        <h1 style={{ margin: "12px 0 4px", fontSize: 24, color: "var(--color-text)" }}>적성검사</h1>
        {test && <p style={{ margin: "0 0 24px", fontSize: 14, color: "var(--color-text-muted)" }}>{test.postingTitle}</p>}

        {error && <p role="alert" style={{ margin: "0 0 16px", color: "var(--color-danger)" }}>{error}</p>}
        {test === null && !error && <LogoLoader />}
        {test?.state === "NOT_STARTED" && <Intro test={test} busy={busy} onStart={begin} />}
        {test?.state === "IN_PROGRESS" && (
          <InProgress test={test} answers={answers} busy={busy} onAnswer={(q, c) => setAnswers((prev) => ({ ...prev, [q]: c }))} onSubmit={submit} />
        )}
        {(test?.state === "PASSED" || test?.state === "FAILED") && <Result test={test} />}
      </div>
    </div>
  );
}

function Intro({ test, busy, onStart }: { test: AptitudeTest; busy: boolean; onStart: () => void }) {
  const rules = [
    `문항 ${test.requiredCount + test.optionalCount}개 (필수 ${test.requiredCount} · 선택 ${test.optionalCount}), 모두 객관식입니다.`,
    "필수 문항은 모두 맞혀야 통과합니다. 하나라도 틀리면 불합격입니다.",
    "선택 문항은 맞힌 만큼 가산점이 붙어 서류 검토에 참고됩니다.",
    `제한 시간은 ${test.timeLimitMinutes}분입니다. 시작하면 새로고침하거나 창을 닫아도 시간이 멈추지 않고, 시간이 다 되면 그때까지의 답으로 자동 제출됩니다.`,
    "한 번만 응시할 수 있습니다. 같은 공고에는 다음 채용 기간에 다시 지원할 수 있습니다.",
    test.deadline ? `응시 기한: 공고 마감일인 ${formatDate(test.deadline)}까지` : "응시 기한: 상시 채용 공고라 기한이 없습니다.",
  ];
  return (
    <section aria-label="적성검사 안내" style={{ ...panelCardStyle }}>
      {/* 이력서를 올리면 바로 이 화면으로 온다. 아직 제출이 끝난 게 아님을 먼저 알린다 */}
      <p
        style={{
          margin: "0 0 20px",
          padding: "12px 14px",
          borderRadius: 10,
          fontSize: 14,
          lineHeight: 1.6,
          fontWeight: 600,
          color: "var(--color-primary)",
          backgroundColor: "color-mix(in srgb, var(--color-primary) 8%, var(--color-surface))",
          wordBreak: "keep-all",
        }}
      >
        이력서가 저장되었습니다. 적성검사를 통과해야 지원서가 최종 제출됩니다.
      </p>
      <h2 style={{ margin: "0 0 12px", fontSize: 18, color: "var(--color-text)" }}>응시 전에 확인해 주세요</h2>
      <ul style={{ margin: "0 0 24px", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8, fontSize: 15, lineHeight: 1.7, color: "var(--color-text)", wordBreak: "keep-all" }}>
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
      <button type="button" onClick={onStart} disabled={busy} style={{ ...primaryButton, opacity: busy ? 0.6 : 1 }}>
        {busy ? <LogoLoader inline label="시작하는 중" /> : "검사 시작"}
      </button>
    </section>
  );
}

function InProgress({
  test,
  answers,
  busy,
  onAnswer,
  onSubmit,
}: {
  test: AptitudeTest;
  answers: Record<number, number>;
  busy: boolean;
  onAnswer: (questionId: number, choice: number) => void;
  onSubmit: (auto: boolean) => void;
}) {
  const remaining = useRemainingSeconds(test.expiresAt, test.now);
  const questions = test.questions ?? [];
  const answered = questions.filter((q) => answers[q.id] !== undefined).length;

  // 0초가 되면 한 번만 자동 제출
  const autoSubmitted = useRef(false);
  useEffect(() => {
    if (remaining !== null && remaining <= 0 && !autoSubmitted.current) {
      autoSubmitted.current = true;
      onSubmit(true);
    }
  }, [remaining, onSubmit]);

  const urgent = remaining !== null && remaining <= 300;
  return (
    <>
      {/* 스크롤해도 보이는 남은 시간·답한 수 */}
      <div
        role="timer"
        aria-live="off"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 5,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          margin: "0 0 20px",
          padding: "12px 16px",
          borderRadius: 12,
          border: `1px solid ${urgent ? "var(--color-danger)" : "var(--color-border)"}`,
          backgroundColor: "var(--color-surface)",
          boxShadow: "0 6px 16px rgba(0, 0, 0, 0.06)",
        }}
      >
        <span style={{ fontSize: 14, color: "var(--color-text-muted)" }}>
          답한 문항 {answered} / {questions.length}
        </span>
        <strong style={{ fontSize: 20, fontVariantNumeric: "tabular-nums", color: urgent ? "var(--color-danger)" : "var(--color-text)" }}>
          남은 시간 {remaining === null ? "--:--" : formatClock(Math.max(0, remaining))}
        </strong>
      </div>

      <ol aria-label="적성검사 문항" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 16 }}>
        {questions.map((q, index) => (
          <li key={q.id} style={{ ...panelCardStyle, padding: 20 }}>
            <fieldset style={{ margin: 0, padding: 0, border: "none" }}>
              <legend style={{ padding: 0, marginBottom: 12, fontSize: 15, lineHeight: 1.6, color: "var(--color-text)", wordBreak: "keep-all" }}>
                <span style={{ fontWeight: 700, marginRight: 6 }}>{index + 1}.</span>
                <span
                  style={{
                    marginRight: 8,
                    padding: "1px 8px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    color: q.required ? "var(--color-danger)" : "var(--color-primary)",
                    backgroundColor: `color-mix(in srgb, ${q.required ? "var(--color-danger)" : "var(--color-primary)"} 10%, transparent)`,
                  }}
                >
                  {q.required ? "필수" : `가산점 +${q.points}`}
                </span>
                {q.question}
              </legend>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {q.choices.map((choice, c) => {
                  const selected = answers[q.id] === c;
                  return (
                    <label
                      key={c}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: `1px solid ${selected ? "var(--color-primary)" : "var(--color-border)"}`,
                        backgroundColor: selected ? "color-mix(in srgb, var(--color-primary) 8%, var(--color-surface))" : "var(--color-surface)",
                        fontSize: 14,
                        lineHeight: 1.6,
                        color: "var(--color-text)",
                        cursor: busy ? "default" : "pointer",
                        wordBreak: "keep-all",
                      }}
                    >
                      <input type="radio" name={`q-${q.id}`} checked={selected} disabled={busy} onChange={() => onAnswer(q.id, c)} style={{ marginTop: 5 }} />
                      <span>{choice}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>

      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 24 }}>
        <button type="button" onClick={() => onSubmit(false)} disabled={busy} style={{ ...primaryButton, opacity: busy ? 0.6 : 1 }}>
          {busy ? <LogoLoader inline label="제출하는 중" /> : "답안 제출"}
        </button>
      </div>
    </>
  );
}

function Result({ test }: { test: AptitudeTest }) {
  const passed = test.state === "PASSED";
  return (
    <section aria-label="적성검사 결과" role="status" style={{ ...panelCardStyle, textAlign: "center", padding: "40px 24px" }}>
      <h2 style={{ margin: "0 0 10px", fontSize: 22, color: passed ? "var(--color-success)" : "var(--color-danger)" }}>
        {passed ? "적성검사를 통과했습니다" : "적성검사에 통과하지 못했습니다"}
      </h2>
      <p style={{ margin: "0 0 24px", fontSize: 15, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
        {passed
          ? "지원서가 최종 제출되었습니다. 채용 담당자가 서류를 검토한 뒤 결과를 이메일로 안내드립니다."
          : `${test.failReason ? `사유: ${TEST_FAIL_REASON_LABEL[test.failReason]}. ` : ""}이번 지원은 접수되지 않았습니다. 다음 채용 기간에 다시 지원해 주세요.`}
      </p>
      <Link to="/careers/applications" style={{ ...primaryButton, display: "inline-block", textDecoration: "none" }}>
        지원현황 보기
      </Link>
    </section>
  );
}

// 남은 초. 서버 시각(now)과 이 PC 시계의 차이를 한 번 재서 보정하므로 PC 시계가 틀려도 맞다
function useRemainingSeconds(expiresAt: string | null, serverNow: string): number | null {
  const [offset] = useState(() => Date.parse(serverNow) - Date.now());
  const compute = useCallback(() => (expiresAt ? Math.floor((Date.parse(expiresAt) - (Date.now() + offset)) / 1000) : null), [expiresAt, offset]);
  const [remaining, setRemaining] = useState<number | null>(compute);
  useEffect(() => {
    const timer = window.setInterval(() => setRemaining(compute()), 1000);
    return () => window.clearInterval(timer);
  }, [compute]);
  return remaining;
}

function formatClock(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${y}.${m}.${d}`;
}

function storageKey(applicationId: number) {
  return `aptitudeAnswers:${applicationId}`;
}

function readSaved(applicationId: number): Record<number, number> {
  try {
    const raw = sessionStorage.getItem(storageKey(applicationId));
    return raw ? (JSON.parse(raw) as Record<number, number>) : {};
  } catch {
    return {};
  }
}

function message(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

const primaryButton: CSSProperties = {
  padding: "12px 24px",
  fontSize: 15,
  fontWeight: 700,
  borderRadius: 8,
  border: "none",
  backgroundColor: "var(--color-primary)",
  color: "var(--color-primary-text)",
  cursor: "pointer",
  fontFamily: "inherit",
};
