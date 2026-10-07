import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { TEST_FAIL_REASON_LABEL, fetchTest, submitTest, type AptitudeTest } from "../api/careers";
import { ErrorRetry } from "../components/ErrorRetry";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { panelCardStyle } from "../styles/shared";

// 적성검사 (/careers/applications/:id/test). 로그인 필요, 본인 지원서만.
//  이력서를 내는 순간 서버에서 30분 타이머가 시작돼 있다. 문항 풀이 → 제출 → 결과. 시간이 다 되면 저절로 제출한다.
//  고른 답은 새로고침에 대비해 이 탭(sessionStorage)에 잠시 둔다. 채점·시간 판정은 서버가 한다
export function AptitudeTestPage() {
  const { id } = useParams();
  const applicationId = Number(id);
  const [test, setTest] = useState<AptitudeTest | null>(null);
  // loadError: 검사를 못 읽음 (다시 시도) / error: 제출 실패
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>(() => readSaved(applicationId));
  // 제출 요청이 나가 있는 동안 또 내지 않는다 (시간이 다 될 즈음 직접 제출한 뒤 자동 제출이 한 번 더 나가 "이미 제출" 오류가 떴다)
  const inFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    fetchTest(applicationId)
      .then((view) => !cancelled && setTest(view))
      .catch((err) => !cancelled && setLoadError(message(err, "적성검사를 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [applicationId, loadAttempt]);

  // 푸는 중에 탭을 닫거나 새로고침·다른 사이트로 가려 하면 브라우저가 한 번 묻는다
  // (닫으면 고른 답이 사라지고, 시간이 지나면 답 없이 시간 초과로 처리된다)
  const inProgress = test?.state === "IN_PROGRESS";
  useEffect(() => {
    if (!inProgress) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [inProgress]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey(applicationId), JSON.stringify(answers));
    } catch {
      // 저장이 막힌 환경에서는 새로고침 때 답이 사라질 뿐이다
    }
  }, [applicationId, answers]);

  // 시간이 다 됐을 때는 묻지 않고 바로 낸다
  const submit = useCallback(
    async (auto: boolean) => {
      if (!test?.questions || inFlight.current) return;
      const unanswered = test.questions.filter((q) => answers[q.id] === undefined).length;
      if (!auto && !window.confirm(unanswered > 0 ? `답하지 않은 문항이 ${unanswered}개 있습니다. 그대로 제출할까요?` : "제출하면 고칠 수 없습니다. 제출할까요?")) return;
      // 확인 창이 떠 있는 동안 자동 제출이 먼저 나갔을 수 있다
      if (inFlight.current) return;
      inFlight.current = true;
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
        // 이미 제출된 검사(다른 탭에서 냈거나 요청이 겹쳤다)면 오류 대신 결과를 다시 읽어 보여 준다
        const latest = await fetchTest(applicationId).catch(() => null);
        if (latest && latest.state !== "IN_PROGRESS") {
          setTest(latest);
        } else {
          setError(message(err, "답안을 제출하지 못했습니다. 다시 눌러 주세요."));
        }
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [applicationId, answers, test],
  );

  return (
    <div>
      <Header />
      <div className="page-fade-up" style={{ maxWidth: 800, margin: "0 auto", padding: "40px 24px", minHeight: "calc(100vh - 73px)" }}>
        <Link
          to="/careers/applications"
          onClick={(e) => {
            // 푸는 중에 나가면 한 번 묻는다. 고른 답은 이 탭에 남아 다시 들어오면 이어 풀 수 있지만, 시간은 계속 흐른다
            if (inProgress && !window.confirm("적성검사를 푸는 중입니다. 나가도 시간은 계속 흐르고, 시간이 지나면 시간 초과로 처리됩니다. 나갈까요?")) e.preventDefault();
          }}
          style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}
        >
          ‹ 지원현황
        </Link>
        <h1 style={{ margin: "12px 0 4px", fontSize: 24, color: "var(--color-text)" }}>적성검사</h1>
        {test && <p style={{ margin: "0 0 24px", fontSize: 14, color: "var(--color-text-muted)" }}>{test.postingTitle}</p>}

        {error && <p role="alert" style={{ margin: "0 0 16px", color: "var(--color-danger)" }}>{error}</p>}
        {test === null && (loadError ? <ErrorRetry message={loadError} onRetry={() => setLoadAttempt((n) => n + 1)} /> : <LogoLoader />)}
        {test?.state === "IN_PROGRESS" && (
          <InProgress test={test} answers={answers} busy={busy} onAnswer={(q, c) => setAnswers((prev) => ({ ...prev, [q]: c }))} onSubmit={submit} />
        )}
        {(test?.state === "PASSED" || test?.state === "FAILED") && <Result test={test} />}
      </div>
    </div>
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
