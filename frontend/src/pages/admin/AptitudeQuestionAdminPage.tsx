import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import {
  createQuestion,
  deleteQuestion,
  fetchCareerScope,
  fetchQuestions,
  updateQuestion,
  type AptitudeQuestion,
  type AptitudeQuestionInput,
  type CareerScope,
} from "../../api/careers";
import { fetchAllAdminPostings } from "../../api/careerPostings";
import { CareerBadge } from "../../components/CareerBadge";
import { EmptyStateCard } from "../../components/EmptyStateCard";
import { ErrorRetry } from "../../components/ErrorRetry";
import { Header } from "../../components/Header";
import { Pagination } from "../../components/Pagination";
import { LogoLoader } from "../../components/LogoLoader";
import { SelectMenu } from "../../components/SelectMenu";
import { careerGroupBySlug } from "../../data/careerGroups";
import type { CareerPosting } from "../../data/careerPostings";
import { inputStyle, labelStyle, panelCardStyle } from "../../styles/shared";

// 목록 필터 값. "all" 은 범위 안의 전부, "common" 은 공통 문항(관리자만), 그 밖에는 직군 slug
type GroupFilter = "all" | "common" | string;
// 세부 필터 값. "all" 은 직군 전부, "common" 은 직군 공통, 그 밖에는 공고 id
type PostingFilter = "all" | "common" | string;

// 직군의 세부 선택지: 직군 공통 + 그 직군의 공고들
function postingOptions(postings: CareerPosting[] | null, group: string): { value: string; label: string }[] {
  return [{ value: "common", label: "직군 공통" }, ...(postings ?? []).filter((p) => p.group === group).map((p) => ({ value: p.id, label: p.title }))];
}

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 직군 slug 를 보이는 이름으로. null 은 공통
function groupLabel(group: string | null): string {
  if (group === null) return "공통";
  return careerGroupBySlug(group)?.name ?? group;
}

// 문제 관리: 적성검사 문항의 등록·수정·삭제. 팀장은 자기 부서 직군의 문항만, 관리자는 모든 직군과 공통 문항까지 다룬다
export function AptitudeQuestionAdminPage() {
  const [scope, setScope] = useState<CareerScope | null>(null);
  const [filter, setFilter] = useState<GroupFilter>("all");
  // 세부(공고) 선택지를 만들 범위 안의 공고. 게시 예정 공고도 넣는다 (시작 전에 그 공고 전용 문항을 준비할 수 있게.
  // 예전에는 공개 목록을 써서 게시 예정 공고가 빠졌다)
  const [allPostings, setAllPostings] = useState<CareerPosting[] | null>(null);
  const [postingsError, setPostingsError] = useState<string | null>(null);
  const [postingsAttempt, setPostingsAttempt] = useState(0);
  const [postingFilter, setPostingFilter] = useState<PostingFilter>("all");
  // 한 페이지 10개 (공용 페이지네이션). 필터를 바꾸면 첫 페이지로
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [rows, setRows] = useState<AptitudeQuestion[] | null>(null);
  // loadError: 목록을 못 읽음 (다시 시도) / error: 지우기 같은 작업 실패
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scopeError, setScopeError] = useState<string | null>(null);
  const [scopeAttempt, setScopeAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ mode: "create" } | { mode: "edit"; question: AptitudeQuestion } | null>(null);
  // 폼은 열릴 때 내려오고 닫힐 때 올라간다(index.css .question-form-*). 닫을 때는 애니메이션이 끝난 뒤 떼어 낸다
  const [closing, setClosing] = useState(false);

  function closeForm() {
    setClosing(true);
    // 애니메이션 종료 이벤트가 오지 않는 환경(움직임 줄이기, 테스트)에서도 반드시 닫힌다
    window.setTimeout(finishClose, 260);
  }

  function finishClose() {
    setForm(null);
    setClosing(false);
  }
  const [busyId, setBusyId] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setScopeError(null);
    fetchCareerScope()
      .then((s) => !cancelled && setScope(s))
      .catch((err) => !cancelled && setScopeError(errorMessage(err, "권한을 확인하지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [scopeAttempt]);

  useEffect(() => {
    let cancelled = false;
    setPostingsError(null);
    fetchAllAdminPostings()
      .then((p) => !cancelled && setAllPostings(p))
      .catch((err) => !cancelled && setPostingsError(errorMessage(err, "공고 목록을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [postingsAttempt]);

  // 세부 필터는 직군을 골랐을 때만 뜻이 있다
  const postingFilterActive = filter !== "all" && filter !== "common";
  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setLoadError(null);
    fetchQuestions(filter === "all" ? null : filter, postingFilterActive && postingFilter !== "all" ? postingFilter : null, page)
      .then((result) => {
        if (cancelled) return;
        // 지워서 마지막 페이지가 비었으면 한 페이지 앞으로
        if (result.content.length === 0 && page > 0) {
          setPage(page - 1);
          return;
        }
        setRows(result.content);
        setTotalPages(result.totalPages);
      })
      .catch((err) => !cancelled && setLoadError(errorMessage(err, "문항을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [filter, postingFilter, postingFilterActive, page, reloadKey]);

  function changeGroupFilter(next: GroupFilter) {
    setFilter(next);
    setPostingFilter("all");
    setPage(0);
    setError(null);
  }

  function changePostingFilter(next: PostingFilter) {
    setPostingFilter(next);
    setPage(0);
    setError(null);
  }

  async function remove(question: AptitudeQuestion) {
    if (!window.confirm("이 문항을 지울까요? 지난 응시 기록의 답안 보기에서도 빠집니다.")) return;
    setBusyId(question.id);
    setError(null);
    try {
      await deleteQuestion(question.id);
      setRows((current) => current?.filter((q) => q.id !== question.id) ?? null);
      // 다음 페이지 첫 문항이 올라오도록 이 페이지를 다시 읽는다
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err, "문항을 지우지 못했습니다."));
    } finally {
      setBusyId(null);
    }
  }

  const filterOptions: { value: GroupFilter; label: string }[] = [
    { value: "all", label: "전체" },
    ...(scope?.all ? [{ value: "common" as GroupFilter, label: "공통" }] : []),
    ...(scope?.groups ?? []).map((g) => ({ value: g as GroupFilter, label: groupLabel(g) })),
  ];

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8, flexWrap: "wrap" }}>
          <h1 style={{ margin: 0, color: "var(--color-text)" }}>문제 관리</h1>
          {/* 좁은 화면(휴대폰)에서는 드롭다운 둘과 추가 버튼이 줄을 바꿔 내려간다 (예전에는 화면 밖으로 넘쳤다) */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <SelectMenu ariaLabel="직군별 보기" value={filter} onChange={changeGroupFilter} minWidth={130} options={filterOptions} />
            {/* 세부(직군 오른쪽): 직군을 골랐을 때 그 직군의 공통·공고별로 좁힌다 */}
            <SelectMenu
              ariaLabel="세부 보기"
              value={postingFilterActive ? postingFilter : "all"}
              onChange={changePostingFilter}
              minWidth={150}
              disabled={!postingFilterActive}
              options={[{ value: "all", label: "전체" }, ...(postingFilterActive ? postingOptions(allPostings, filter) : [])]}
            />
            {/* 한 번 누르면 폼이 열리고, 열린 채로 다시 누르면 닫힌다. + 는 열려 있는 동안 × 모양으로 돌아간다 */}
            <button
              type="button"
              onClick={() => (form && !closing ? closeForm() : setForm({ mode: "create" }))}
              disabled={!scope}
              aria-expanded={form !== null && !closing}
              style={{ ...primaryButtonStyle, display: "inline-flex", alignItems: "center", gap: 6, lineHeight: 1 }}
            >
              {/* + 는 글자보다 위로 뜨기 쉬워 따로 크기·줄높이를 맞춘다 */}
              <span aria-hidden="true" style={{ fontSize: 17, lineHeight: 1, position: "relative", top: -1, display: "inline-block", transition: "transform 0.2s ease", transform: form && !closing ? "rotate(45deg)" : "none" }}>
                +
              </span>
              문항 추가
            </button>
          </div>
        </div>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
          지원자가 이력서를 낸 뒤 30분 동안 푸는 적성검사 문항입니다. 필수 문항은 하나라도 틀리면 불합격, 가산점 문항은 맞히면 점수가 더해집니다.
          {scope && !scope.all && " 우리 팀 직군의 문항만 다룰 수 있습니다."}
        </p>

        {scopeError && <ErrorRetry message={scopeError} onRetry={() => setScopeAttempt((n) => n + 1)} />}
        {postingsError && <ErrorRetry message={postingsError} onRetry={() => setPostingsAttempt((n) => n + 1)} />}
        {error && (
          <p role="alert" style={{ margin: "0 0 12px", fontSize: 14, color: "var(--color-danger)" }}>
            {error}
          </p>
        )}

        {form && scope && (
          <div
            className={closing ? "question-form question-form-leave" : "question-form question-form-enter"}
            style={{ marginBottom: 20 }}
            onAnimationEnd={() => {
              if (closing) finishClose();
            }}
          >
            {/* 수정할 문항이 바뀌면 폼을 새로 만든다. 같은 폼을 다시 쓰면 앞 문항의 내용이 남은 채 다른 문항에 저장됐다 */}
            <QuestionForm
              key={form.mode === "edit" ? `edit-${form.question.id}` : "create"}
              scope={scope}
              postings={allPostings}
              initial={form.mode === "edit" ? form.question : null}
              defaultGroup={filter !== "all" && filter !== "common" ? filter : scope.all ? null : (scope.groups[0] ?? null)}
              defaultPosting={postingFilterActive && postingFilter !== "all" ? postingFilter : "common"}
              onSaved={() => {
                closeForm();
                setReloadKey((k) => k + 1);
              }}
              onCancel={closeForm}
            />
          </div>
        )}

        <section style={{ ...panelCardStyle, padding: 0 }} aria-label="문항 목록">
          {scope && !scope.all && scope.groups.length === 0 ? (
            <EmptyStateCard style={{ border: "none" }}>우리 팀이 맡은 채용 직군이 없어 다룰 문항이 없습니다.</EmptyStateCard>
          ) : rows === null ? (
            loadError ? (
              <ErrorRetry message={loadError} onRetry={() => setReloadKey((k) => k + 1)} style={{ margin: 0, padding: 20 }} />
            ) : (
              <LogoLoader size={28} style={{ padding: "28px 0" }} />
            )
          ) : rows.length === 0 ? (
            <EmptyStateCard style={{ border: "none" }}>등록된 문항이 없습니다.</EmptyStateCard>
          ) : (
            <div className="table-scroll-medium">
              {/* 열이 많아 1000px 미만에서는 표만 카드 안에서 가로로 스크롤한다 (페이지 전체가 옆으로 밀리지 않게) */}
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ color: "var(--color-text-muted)", fontSize: 12 }}>
                    <th style={{ ...thStyle, borderTopLeftRadius: 12 }}>번호</th>
                    <th style={thStyle}>직군</th>
                    <th style={thStyle}>세부</th>
                    <th style={thStyle}>구분</th>
                    <th style={thStyle}>문항</th>
                    <th style={thStyle}>정답</th>
                    <th style={thStyle}>상태</th>
                    <th style={{ ...thStyle, borderTopRightRadius: 12 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((q, index) => (
                    <tr key={q.id} style={{ borderTop: "1px solid var(--color-border)", opacity: q.active ? 1 : 0.55 }}>
                      <td style={{ ...tdStyle, whiteSpace: "nowrap", color: "var(--color-text-muted)" }}>{page * 10 + index + 1}</td>
                      <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{groupLabel(q.postingGroup)}</td>
                      <td style={{ ...tdStyle, minWidth: 120, color: q.postingId ? "var(--color-text)" : "var(--color-text-muted)" }}>
                        {q.postingGroup === null ? "-" : q.postingId ? (q.postingTitle ?? q.postingId) : "직군 공통"}
                      </td>
                      <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                        <CareerBadge tone={q.required ? "primary" : "muted"}>{q.required ? "필수" : `가산점 +${q.points}`}</CareerBadge>
                      </td>
                      <td style={{ ...tdStyle, minWidth: 260 }}>
                        <span style={{ display: "block", wordBreak: "keep-all" }}>{q.question}</span>
                        <span style={{ display: "block", marginTop: 4, fontSize: 12, color: "var(--color-text-muted)" }}>
                          보기 {q.choices.length}개{q.served && " · 출제됨"}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, minWidth: 140 }}>{q.choices[q.answerIndex]}</td>
                      <td style={{ ...tdStyle, whiteSpace: "nowrap", color: q.active ? "var(--color-text)" : "var(--color-text-muted)" }}>{q.active ? "출제 중" : "출제 안 함"}</td>
                      <td style={{ ...tdStyle, whiteSpace: "nowrap", textAlign: "right" }}>
                        <button type="button" onClick={() => setForm({ mode: "edit", question: q })} disabled={busyId === q.id} aria-label={`문항 ${q.id} 수정`} style={linkButtonStyle}>
                          수정
                        </button>
                        {/* 출제된 문항은 지울 수 없다 (출제 안 함으로 돌린다) */}
                        <button
                          type="button"
                          onClick={() => void remove(q)}
                          disabled={busyId === q.id || q.served}
                          title={q.served ? "이미 출제된 문항은 지울 수 없습니다. 수정에서 출제에 포함을 끄세요." : undefined}
                          aria-label={`문항 ${q.id} 삭제`}
                          style={{ ...linkButtonStyle, marginLeft: 12, color: q.served ? "var(--color-text-muted)" : "var(--color-danger)", cursor: q.served ? "not-allowed" : "pointer" }}
                        >
                          삭제
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
      </div>
    </div>
  );
}

// 문항 등록·수정 폼. 보기는 한 줄에 하나씩(기본 2개, + 로 8개까지) 적고, 정답은 줄 앞의 동그라미로 고른다
function QuestionForm({ scope, postings, initial, defaultGroup, defaultPosting, onSaved, onCancel }: { scope: CareerScope; postings: CareerPosting[] | null; initial: AptitudeQuestion | null; defaultGroup: string | null; defaultPosting: string; onSaved: () => void; onCancel: () => void }) {
  const [group, setGroup] = useState<string>(initial ? (initial.postingGroup ?? "common") : (defaultGroup ?? (scope.all ? "common" : "")));
  // 세부: "common" 은 직군 공통, 아니면 공고 id. 직군을 바꾸면 직군 공통으로 돌아간다
  const [posting, setPosting] = useState<string>(initial ? (initial.postingId ?? "common") : defaultPosting);
  const [required, setRequired] = useState(initial?.required ?? true);
  // 가산점: 새 문항은 1점, 고칠 때는 저장된 값 그대로 (0점이던 문항을 1점으로 바꿔 불러오면 출제된 문항은 저장이 거절됐다)
  const [points, setPoints] = useState(initial && !initial.required ? String(initial.points) : "1");
  const [question, setQuestion] = useState(initial?.question ?? "");
  const [choiceRows, setChoiceRows] = useState<string[]>(initial ? [...initial.choices] : ["", ""]);
  const [answerIndex, setAnswerIndex] = useState(initial?.answerIndex ?? 0);
  // 출제된 문항: 채점에 쓰이는 칸은 잠근다 (서버도 같은 기준으로 거절한다)
  const locked = initial?.served ?? false;
  const [active, setActive] = useState(initial?.active ?? true);
  const [sortOrder, setSortOrder] = useState(String(initial?.sortOrder ?? 0));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choices = choiceRows.map((c) => c.trim());
  const choicesFilled = choices.length >= 2 && choices.every((c) => c !== "");
  const groupOptions = [...(scope.all ? [{ value: "common", label: "공통 (모든 직군)" }] : []), ...scope.groups.map((g) => ({ value: g, label: groupLabel(g) }))];
  const canSubmit = group !== "" && question.trim() !== "" && choicesFilled && answerIndex < choices.length && !submitting;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const input: AptitudeQuestionInput = {
      postingGroup: group === "common" ? null : group,
      postingId: group === "common" || posting === "common" ? null : posting,
      required,
      question: question.trim(),
      choices,
      answerIndex,
      // 빈칸이면 서버가 1점으로 둔다 (예전에는 빈칸이 0점으로 저장됐다)
      points: required ? 0 : points.trim() === "" ? null : Math.max(0, Number(points) || 0),
      active,
      sortOrder: Math.max(0, Number(sortOrder) || 0),
    };
    try {
      if (initial) await updateQuestion(initial.id, input);
      else await createQuestion(input);
      onSaved();
    } catch (err) {
      setError(errorMessage(err, "문항을 저장하지 못했습니다."));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={initial ? "문항 수정" : "문항 추가"} style={{ padding: 20, borderRadius: 12, border: "1px solid var(--color-primary)", backgroundColor: "var(--color-surface)", display: "flex", flexDirection: "column", gap: 14 }}>
      <strong style={{ fontSize: 15, color: "var(--color-text)" }}>{initial ? "문항 수정" : "문항 추가"}</strong>
      {locked && (
        <p role="note" style={{ margin: 0, fontSize: 13, color: "var(--color-warning)", fontWeight: 600 }}>
          이미 출제된 문항이라 문항·보기·정답·구분·가산점은 고칠 수 없습니다. 바꾸려면 출제에 포함을 끄고 새 문항을 만들어 주세요.
        </p>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        <div>
          <span style={labelStyle}>직군</span>
          <SelectMenu
            ariaLabel="문항 직군"
            value={group}
            onChange={(g) => {
              setGroup(g);
              setPosting("common");
            }}
            minWidth={160}
            options={groupOptions}
          />
        </div>
        <div>
          <span style={labelStyle}>세부</span>
          <SelectMenu
            ariaLabel="문항 세부"
            value={group === "common" || group === "" ? "common" : posting}
            onChange={setPosting}
            minWidth={180}
            disabled={group === "common" || group === ""}
            options={group === "common" || group === "" ? [{ value: "common", label: "-" }] : postingOptions(postings, group)}
          />
        </div>
        <div>
          <span style={labelStyle}>구분</span>
          <div role="radiogroup" aria-label="문항 구분" style={{ display: "flex", gap: 14, fontSize: 14, color: "var(--color-text)", paddingTop: 8 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="radio" name="kind" checked={required} onChange={() => setRequired(true)} disabled={locked} style={controlStyle} /> 필수
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="radio" name="kind" checked={!required} onChange={() => setRequired(false)} disabled={locked} style={controlStyle} /> 가산점
            </label>
          </div>
        </div>
        {/* 가산점 칸은 늘 같은 자리에 두고 필수 문항일 때만 잠근다 (칸이 나타났다 사라지면 폼이 흔들린다) */}
        <div>
          <label htmlFor="q-points" style={labelStyle}>
            가산점
          </label>
          <input
            id="q-points"
            type="number"
            min={0}
            max={100}
            value={required ? "" : points}
            onChange={(e) => setPoints(e.target.value)}
            disabled={required || locked}
            placeholder={required ? "-" : undefined}
            style={{ ...inputStyle, ...(required || locked ? { backgroundColor: "var(--color-button-bg)", color: "var(--color-text-muted)", cursor: "not-allowed" } : {}) }}
          />
        </div>
        <div>
          <label htmlFor="q-order" style={labelStyle}>
            출제 순서
          </label>
          <input id="q-order" type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} style={inputStyle} />
        </div>
      </div>

      {/* 문항: 이름표 없이 칸 안의 안내 문구로 */}
      <textarea id="q-question" aria-label="문항" value={question} onChange={(e) => setQuestion(e.target.value)} rows={3} maxLength={1000} required readOnly={locked} placeholder="문항을 적어주세요." style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit", ...(locked ? { backgroundColor: "var(--color-button-bg)", color: "var(--color-text-muted)" } : {}) }} />

      {/* 보기: 한 줄에 하나. 줄 앞 동그라미가 정답 표시, 줄 끝 × 로 지우고(2개는 남긴다), 아래 + 로 8개까지 더한다 */}
      <div>
        <div role="radiogroup" aria-label="정답" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {choiceRows.map((text, i) => (
            <div key={i} className="choice-row" style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <input type="radio" name="answer" aria-label={`보기 ${i + 1} 정답`} checked={answerIndex === i} onChange={() => setAnswerIndex(i)} disabled={locked} style={controlStyle} />
              <span style={{ width: 20, fontSize: 13, color: "var(--color-text-muted)", textAlign: "right", flexShrink: 0 }}>{i + 1}.</span>
              <input
                aria-label={`보기 ${i + 1}`}
                value={text}
                onChange={(e) => setChoiceRows((rows) => rows.map((r, j) => (j === i ? e.target.value : r)))}
                maxLength={300}
                readOnly={locked}
                placeholder={`${i + 1}번 보기`}
                style={{ ...inputStyle, flex: 1, ...(answerIndex === i ? { borderColor: "var(--color-primary)" } : {}), ...(locked ? { backgroundColor: "var(--color-button-bg)", color: "var(--color-text-muted)" } : {}) }}
              />
              <button
                type="button"
                onClick={() => {
                  setChoiceRows((rows) => rows.filter((_, j) => j !== i));
                  setAnswerIndex((a) => (a === i ? 0 : a > i ? a - 1 : a));
                }}
                disabled={choiceRows.length <= 2 || locked}
                aria-label={`보기 ${i + 1} 지우기`}
                style={{ ...iconButtonStyle, visibility: choiceRows.length <= 2 || locked ? "hidden" : "visible" }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        {/* 줄 추가: 가운데의 동그란 + 버튼 (8개가 되면 사라진다) */}
        {choiceRows.length < 8 && !locked && (
          <div style={{ display: "flex", justifyContent: "center", marginTop: 10 }}>
            <button type="button" onClick={() => setChoiceRows((rows) => [...rows, ""])} aria-label="보기 추가" title="보기 추가" className="choice-add-button" style={addButtonStyle}>
              +
            </button>
          </div>
        )}
      </div>

      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--color-text)", cursor: "pointer" }}>
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} style={controlStyle} /> 출제에 포함
      </label>

      {error && <p style={{ margin: 0, fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button type="button" onClick={onCancel} disabled={submitting} style={secondaryButtonStyle}>
          취소
        </button>
        <button type="submit" disabled={!canSubmit} style={{ ...primaryButtonStyle, opacity: canSubmit ? 1 : 0.5 }}>
          {submitting ? "저장 중..." : initial ? "저장" : "추가"}
        </button>
      </div>
    </form>
  );
}

const thStyle: CSSProperties = { textAlign: "left", fontWeight: 600, padding: "10px 14px", whiteSpace: "nowrap", backgroundColor: "var(--color-button-bg)" };
const tdStyle: CSSProperties = { padding: "10px 14px", color: "var(--color-text)", verticalAlign: "top" };
const linkButtonStyle: CSSProperties = { padding: 0, border: "none", background: "transparent", color: "var(--color-primary)", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", fontSize: 13 };
const primaryButtonStyle: CSSProperties = { padding: "9px 16px", fontSize: 14, fontWeight: 700, borderRadius: 8, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", cursor: "pointer", fontFamily: "inherit" };
// 라디오·체크박스: 로그인 화면의 체크박스와 같은 파란 강조색·크기로 통일
const controlStyle: CSSProperties = { width: 14, height: 14, margin: 0, flexShrink: 0, cursor: "pointer", accentColor: "var(--color-primary)" };
const addButtonStyle: CSSProperties = { width: 32, height: 32, borderRadius: "50%", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", color: "var(--color-primary)", fontSize: 20, lineHeight: 1, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" };
const iconButtonStyle: CSSProperties = { flexShrink: 0, width: 28, height: 28, border: "none", background: "transparent", color: "var(--color-text-muted)", fontSize: 18, lineHeight: 1, cursor: "pointer" };
const secondaryButtonStyle: CSSProperties = { padding: "9px 16px", fontSize: 14, fontWeight: 600, borderRadius: 8, border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", color: "var(--color-text)", cursor: "pointer", fontFamily: "inherit" };
