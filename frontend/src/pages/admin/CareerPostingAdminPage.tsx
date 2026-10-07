import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { createPosting, deletePosting, fetchAdminPostings, updatePosting, type CareerPostingInput } from "../../api/careerPostings";
import { ApiError } from "../../api/client";
import { fetchCareerScope, type CareerScope } from "../../api/careers";
import { CareerBadge } from "../../components/CareerBadge";
import { DatePicker } from "../../components/DatePicker";
import { EmptyStateCard } from "../../components/EmptyStateCard";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { ErrorRetry } from "../../components/ErrorRetry";
import { Pagination } from "../../components/Pagination";
import { SelectMenu } from "../../components/SelectMenu";
import { careerGroupBySlug } from "../../data/careerGroups";
import { formatPeriod, isPostingClosed, isPostingScheduled, type CareerPosting } from "../../data/careerPostings";
import { slugify } from "../../lib/slugify";
import { inputStyle, labelStyle, panelCardStyle } from "../../styles/shared";

const EMPLOYMENT_TYPES = ["정규직", "계약직", "인턴"];

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

function groupLabel(group: string): string {
  return careerGroupBySlug(group)?.name ?? group;
}

// 오늘 날짜 YYYY-MM-DD (새 공고의 게시일 기본값)
function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// 공고 관리: 채용공고 만들기·고치기·지우기. 팀장은 자기 부서 직군의 공고만, 관리자는 전부 다룬다.
// 여기서 고친 공고는 공개 채용 페이지에 바로 반영된다
export function CareerPostingAdminPage() {
  const [scope, setScope] = useState<CareerScope | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [rows, setRows] = useState<CareerPosting[] | null>(null);
  // 한 페이지 10개 (공용 페이지네이션). 필터를 바꾸면 첫 페이지로
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  // loadError: 목록을 못 읽음 / scopeError: 권한을 못 읽음 (둘 다 다시 시도) / error: 지우기 같은 작업 실패
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scopeError, setScopeError] = useState<string | null>(null);
  const [scopeAttempt, setScopeAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ mode: "create" } | { mode: "edit"; posting: CareerPosting } | null>(null);
  // 폼은 열릴 때 내려오고 닫힐 때 올라간다 (문제 관리와 같은 움직임, index.css .question-form-*)
  const [closing, setClosing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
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
    setRows(null);
    setLoadError(null);
    fetchAdminPostings(filter === "all" ? null : filter, page)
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
      .catch((err) => !cancelled && setLoadError(errorMessage(err, "공고를 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [filter, page, reloadKey]);

  function changeFilter(next: string) {
    setFilter(next);
    setPage(0);
  }

  function closeForm() {
    setClosing(true);
    // 애니메이션 종료 이벤트가 오지 않는 환경(움직임 줄이기, 테스트)에서도 반드시 닫힌다
    window.setTimeout(finishClose, 260);
  }

  function finishClose() {
    setForm(null);
    setClosing(false);
  }

  async function remove(posting: CareerPosting) {
    if (!window.confirm(`"${posting.title}" 공고를 지울까요? 채용 페이지에서 바로 사라집니다. 이미 받은 지원서는 채용 관리에 그대로 남습니다.`)) return;
    const key = `${posting.group}/${posting.id}`;
    setBusyKey(key);
    setError(null);
    try {
      await deletePosting(posting.group, posting.id);
      setRows((current) => current?.filter((p) => `${p.group}/${p.id}` !== key) ?? null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err, "공고를 지우지 못했습니다."));
    } finally {
      setBusyKey(null);
    }
  }

  const filterOptions = [{ value: "all", label: "전체" }, ...(scope?.groups ?? []).map((g) => ({ value: g, label: groupLabel(g) }))];
  const formOpen = form !== null && !closing;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8, flexWrap: "wrap" }}>
          <h1 style={{ margin: 0, color: "var(--color-text)" }}>공고 관리</h1>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <SelectMenu ariaLabel="직군별 보기" value={filter} onChange={changeFilter} minWidth={130} options={filterOptions} />
            {/* 한 번 누르면 폼이 열리고, 열린 채로 다시 누르면 닫힌다. + 는 열려 있는 동안 × 모양으로 돌아간다 */}
            <button
              type="button"
              onClick={() => (formOpen ? closeForm() : setForm({ mode: "create" }))}
              disabled={!scope}
              aria-expanded={formOpen}
              style={{ ...primaryButtonStyle, display: "inline-flex", alignItems: "center", gap: 6, lineHeight: 1 }}
            >
              <span aria-hidden="true" style={{ fontSize: 17, lineHeight: 1, position: "relative", top: -1, display: "inline-block", transition: "transform 0.2s ease", transform: formOpen ? "rotate(45deg)" : "none" }}>
                +
              </span>
              공고 추가
            </button>
          </div>
        </div>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
          채용 페이지에 올라가는 공고입니다. 고치면 바로 반영됩니다.
          {scope && !scope.all && " 우리 팀 직군의 공고만 다룰 수 있습니다."}
        </p>

        {scopeError && <ErrorRetry message={scopeError} onRetry={() => setScopeAttempt((n) => n + 1)} />}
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
            <PostingForm
              // 다른 공고를 고치러 가면 폼을 새로 그린다
              key={form.mode === "edit" ? `${form.posting.group}/${form.posting.id}` : "create"}
              scope={scope}
              initial={form.mode === "edit" ? form.posting : null}
              defaultGroup={filter !== "all" ? filter : (scope.groups[0] ?? "")}
              onSaved={() => {
                closeForm();
                setReloadKey((k) => k + 1);
              }}
              onCancel={closeForm}
            />
          </div>
        )}

        <section style={{ ...panelCardStyle, padding: 0 }} aria-label="공고 목록">
          {rows === null ? (
            loadError ? (
              <ErrorRetry message={loadError} onRetry={() => setReloadKey((k) => k + 1)} style={{ margin: 0, padding: 20 }} />
            ) : (
              <LogoLoader size={28} style={{ padding: "28px 0" }} />
            )
          ) : rows.length === 0 ? (
            <EmptyStateCard style={{ border: "none" }}>등록된 공고가 없습니다.</EmptyStateCard>
          ) : (
            <div className="table-scroll-medium">
              {/* 열이 많아 1000px 미만에서는 표만 카드 안에서 가로로 스크롤한다 */}
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ color: "var(--color-text-muted)", fontSize: 12 }}>
                    <th style={{ ...thStyle, borderTopLeftRadius: 12 }}>번호</th>
                    <th style={thStyle}>직군</th>
                    <th style={thStyle}>공고</th>
                    <th style={thStyle}>조건</th>
                    <th style={thStyle}>접수 기간</th>
                    <th style={{ ...thStyle, borderTopRightRadius: 12 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p, index) => {
                    const key = `${p.group}/${p.id}`;
                    const closed = isPostingClosed(p);
                    return (
                      <tr key={key} style={{ borderTop: "1px solid var(--color-border)" }}>
                        <td style={{ ...tdStyle, whiteSpace: "nowrap", color: "var(--color-text-muted)" }}>{page * 10 + index + 1}</td>
                        <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{groupLabel(p.group)}</td>
                        <td style={{ ...tdStyle, minWidth: 200 }}>
                          <Link to={`/careers/${p.group}/${p.id}`} style={{ fontWeight: 600, color: "var(--color-text)", textDecoration: "none" }}>
                            {p.title}
                          </Link>
                          <span style={{ display: "block", marginTop: 2, fontSize: 12, color: "var(--color-text-muted)" }}>/{p.group}/{p.id}</span>
                        </td>
                        <td style={{ ...tdStyle, minWidth: 180 }}>
                          {p.team}
                          <span style={{ display: "block", fontSize: 12, color: "var(--color-text-muted)" }}>
                            {p.employmentType} | {p.experience}
                          </span>
                        </td>
                        <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                          {formatPeriod(p)}
                          {closed && (
                            <span style={{ display: "block", marginTop: 4 }}>
                              <CareerBadge tone="muted">마감</CareerBadge>
                            </span>
                          )}
                          {/* 게시일 전 공고는 공개 화면에 아직 나오지 않는다 */}
                          {!closed && isPostingScheduled(p) && (
                            <span style={{ display: "block", marginTop: 4 }}>
                              <CareerBadge tone="muted">게시 예정</CareerBadge>
                            </span>
                          )}
                          {/* 낼 문항이 없으면 지원을 받을 수 없다 (서버가 이력서를 받기 전에 거절한다) */}
                          {p.questionCount === 0 && !closed && (
                            <span role="note" style={{ display: "block", marginTop: 4, fontSize: 12, fontWeight: 600, color: "var(--color-warning)", whiteSpace: "normal" }}>
                              적성검사 문항이 없어 지원을 받을 수 없습니다
                            </span>
                          )}
                        </td>
                        <td style={{ ...tdStyle, whiteSpace: "nowrap", textAlign: "right" }}>
                          <button type="button" onClick={() => setForm({ mode: "edit", posting: p })} disabled={busyKey === key} aria-label={`${p.title} 수정`} style={linkButtonStyle}>
                            수정
                          </button>
                          <button type="button" onClick={() => void remove(p)} disabled={busyKey === key} aria-label={`${p.title} 삭제`} style={{ ...linkButtonStyle, marginLeft: 12, color: "var(--color-danger)" }}>
                            삭제
                          </button>
                        </td>
                      </tr>
                    );
                  })}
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

// 공고 만들기·고치기 폼. 주소(직군·공고 주소)는 만들 때만 정하고 고칠 때는 잠근다 (지원서·적성검사 문항이 이 주소를 가리킨다)
function PostingForm({ scope, initial, defaultGroup, onSaved, onCancel }: { scope: CareerScope; initial: CareerPosting | null; defaultGroup: string; onSaved: () => void; onCancel: () => void }) {
  const editing = initial !== null;
  const [group, setGroup] = useState(initial?.group ?? defaultGroup);
  const [slug, setSlug] = useState(initial?.id ?? "");
  // 새 공고는 제목을 적는 대로 주소를 만든다. 주소를 직접 고치면 그 뒤로는 제목을 따라가지 않는다 (지우면 다시 따라간다)
  const [slugTouched, setSlugTouched] = useState(false);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [team, setTeam] = useState(initial?.team ?? "");
  const [employmentType, setEmploymentType] = useState<string>(initial?.employmentType ?? "정규직");
  const [experience, setExperience] = useState(initial?.experience ?? "");
  const [location, setLocation] = useState(initial?.location ?? "서울 강남");
  const [postedOn, setPostedOn] = useState(initial?.postedOn ?? todayKey());
  const [always, setAlways] = useState(initial ? initial.deadline === null : false);
  const [deadline, setDeadline] = useState(initial?.deadline ?? "");
  const [responsibilities, setResponsibilities] = useState<string[]>(initial ? [...initial.responsibilities] : [""]);
  const [requirements, setRequirements] = useState<string[]>(initial ? [...initial.requirements] : [""]);
  const [preferred, setPreferred] = useState<string[]>(initial ? [...initial.preferred] : []);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slugValid = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
  const filled = (list: string[]) => list.map((s) => s.trim()).filter((s) => s !== "");
  const canSubmit =
    group !== "" &&
    (editing || slugValid) &&
    title.trim() !== "" &&
    team.trim() !== "" &&
    experience.trim() !== "" &&
    location.trim() !== "" &&
    postedOn !== "" &&
    (always || deadline !== "") &&
    filled(responsibilities).length > 0 &&
    filled(requirements).length > 0 &&
    !submitting;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const input: CareerPostingInput = {
      group,
      id: slug,
      title: title.trim(),
      team: team.trim(),
      employmentType,
      experience: experience.trim(),
      location: location.trim(),
      postedOn,
      deadline: always ? null : deadline,
      responsibilities: filled(responsibilities),
      requirements: filled(requirements),
      preferred: filled(preferred),
    };
    try {
      if (initial) await updatePosting(initial.group, initial.id, input);
      else await createPosting(input);
      onSaved();
    } catch (err) {
      setError(errorMessage(err, "공고를 저장하지 못했습니다."));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={editing ? "공고 수정" : "공고 추가"} style={{ padding: 20, borderRadius: 12, border: "1px solid var(--color-primary)", backgroundColor: "var(--color-surface)", display: "flex", flexDirection: "column", gap: 14 }}>
      <strong style={{ fontSize: 15, color: "var(--color-text)" }}>{editing ? "공고 수정" : "공고 추가"}</strong>

      <input
        aria-label="공고 제목"
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          if (!editing && !slugTouched) setSlug(slugify(e.target.value));
        }}
        maxLength={150}
        placeholder="공고 제목을 적어주세요."
        style={inputStyle}
      />

      <div style={gridStyle}>
        <div>
          <span style={labelStyle}>직군</span>
          <SelectMenu ariaLabel="공고 직군" value={group} onChange={setGroup} minWidth={160} disabled={editing} options={scope.groups.map((g) => ({ value: g, label: groupLabel(g) }))} />
        </div>
        <div>
          <label htmlFor="p-slug" style={labelStyle}>
            공고 주소
          </label>
          <input
            id="p-slug"
            value={slug}
            onChange={(e) => {
              const next = e.target.value.toLowerCase();
              setSlug(next);
              setSlugTouched(next !== "");
            }}
            disabled={editing}
            placeholder="제목을 적으면 채워집니다"
            maxLength={80}
            style={{ ...inputStyle, ...(editing ? lockedStyle : {}) }}
          />
          {!editing && slug !== "" && !slugValid && <p style={hintErrorStyle}>영어 소문자·숫자·하이픈(-)만 쓸 수 있습니다.</p>}
        </div>
        <div>
          <span style={labelStyle}>고용 형태</span>
          <SelectMenu ariaLabel="고용 형태" value={employmentType} onChange={setEmploymentType} minWidth={140} options={EMPLOYMENT_TYPES.map((t) => ({ value: t, label: t }))} />
        </div>
      </div>

      <div style={gridStyle}>
        <input aria-label="소속 팀" value={team} onChange={(e) => setTeam(e.target.value)} maxLength={50} placeholder="소속 팀 (예: 플랫폼개발팀)" style={inputStyle} />
        <input aria-label="경력 조건" value={experience} onChange={(e) => setExperience(e.target.value)} maxLength={100} placeholder="경력 조건 (예: 경력 3년 이상)" style={inputStyle} />
        <input aria-label="근무지" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={100} placeholder="근무지 (예: 서울 강남 | 주 2회 재택)" style={inputStyle} />
      </div>

      <div style={{ ...gridStyle, alignItems: "end" }}>
        <div>
          <span style={labelStyle}>게시일</span>
          {initial?.hasApplications ? (
            // 지원서가 들어온 채용 기간은 게시일을 잠근다: 바꾸면 새 기간이 열려 떨어진 지원자가 다시 지원·재응시할 수 있었다 (서버도 거절한다)
            <>
              <input aria-label="게시일" value={postedOn} readOnly aria-describedby="posted-on-locked" style={{ ...inputStyle, color: "var(--color-text-muted)" }} />
              <p id="posted-on-locked" style={{ margin: "4px 0 0", fontSize: 12, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
                지원서가 들어온 공고라 게시일을 바꿀 수 없습니다. 새 채용 기간은 새 공고로 올려 주세요.
              </p>
            </>
          ) : (
            <DatePicker value={postedOn} onChange={setPostedOn} ariaLabel="게시일" required style={inputStyle} />
          )}
        </div>
        <div>
          <span style={labelStyle}>마감일</span>
          {always ? (
            <input aria-label="마감일" value="상시 채용" disabled style={{ ...inputStyle, ...lockedStyle }} />
          ) : (
            <DatePicker value={deadline} onChange={setDeadline} ariaLabel="마감일" min={postedOn} style={inputStyle} />
          )}
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--color-text)", cursor: "pointer", paddingBottom: 10 }}>
          <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} style={controlStyle} /> 상시 채용
        </label>
      </div>

      <LineList label="주요 업무" items={responsibilities} onChange={setResponsibilities} min={1} />
      <LineList label="자격 요건" items={requirements} onChange={setRequirements} min={1} />
      <LineList label="우대 사항" items={preferred} onChange={setPreferred} min={0} />

      {error && <p style={{ margin: 0, fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button type="button" onClick={onCancel} disabled={submitting} style={secondaryButtonStyle}>
          취소
        </button>
        <button type="submit" disabled={!canSubmit} style={{ ...primaryButtonStyle, opacity: canSubmit ? 1 : 0.5 }}>
          {submitting ? "저장 중..." : editing ? "저장" : "추가"}
        </button>
      </div>
    </form>
  );
}

// 항목 목록 편집: 한 줄에 한 항목, 줄 끝 × 로 지우고(min 개는 남긴다), 가운데 + 로 20개까지 더한다 (문제 관리의 보기와 같은 모양)
function LineList({ label, items, onChange, min }: { label: string; items: string[]; onChange: (items: string[]) => void; min: number }) {
  return (
    <div role="group" aria-label={label}>
      <span style={labelStyle}>{label}</span>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {items.map((text, i) => (
          <div key={i} className="choice-row" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 20, fontSize: 13, color: "var(--color-text-muted)", textAlign: "right", flexShrink: 0 }}>{i + 1}.</span>
            <input
              aria-label={`${label} ${i + 1}`}
              value={text}
              onChange={(e) => onChange(items.map((item, j) => (j === i ? e.target.value : item)))}
              maxLength={300}
              style={{ ...inputStyle, flex: 1 }}
            />
            <button
              type="button"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              aria-label={`${label} ${i + 1} 지우기`}
              style={{ ...iconButtonStyle, visibility: items.length <= min ? "hidden" : "visible" }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      {items.length < 20 && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: items.length === 0 ? 0 : 10 }}>
          <button type="button" onClick={() => onChange([...items, ""])} aria-label={`${label} 추가`} title={`${label} 추가`} className="choice-add-button" style={addButtonStyle}>
            +
          </button>
        </div>
      )}
    </div>
  );
}

const gridStyle: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 };
const lockedStyle: CSSProperties = { backgroundColor: "var(--color-button-bg)", color: "var(--color-text-muted)", cursor: "not-allowed" };
const hintErrorStyle: CSSProperties = { margin: "6px 0 0", fontSize: 12, color: "var(--color-danger)" };
const thStyle: CSSProperties = { textAlign: "left", fontWeight: 600, padding: "10px 14px", whiteSpace: "nowrap", backgroundColor: "var(--color-button-bg)" };
const tdStyle: CSSProperties = { padding: "10px 14px", color: "var(--color-text)", verticalAlign: "top" };
const linkButtonStyle: CSSProperties = { padding: 0, border: "none", background: "transparent", color: "var(--color-primary)", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", fontSize: 13 };
const primaryButtonStyle: CSSProperties = { padding: "9px 16px", fontSize: 14, fontWeight: 700, borderRadius: 8, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", cursor: "pointer", fontFamily: "inherit" };
const secondaryButtonStyle: CSSProperties = { padding: "9px 16px", fontSize: 14, fontWeight: 600, borderRadius: 8, border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", color: "var(--color-text)", cursor: "pointer", fontFamily: "inherit" };
// 체크박스: 로그인 화면·문제 관리와 같은 파란 강조색·크기
const controlStyle: CSSProperties = { width: 14, height: 14, margin: 0, flexShrink: 0, cursor: "pointer", accentColor: "var(--color-primary)" };
const addButtonStyle: CSSProperties = { width: 32, height: 32, borderRadius: "50%", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", color: "var(--color-primary)", fontSize: 20, lineHeight: 1, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" };
const iconButtonStyle: CSSProperties = { flexShrink: 0, width: 28, height: 28, border: "none", background: "transparent", color: "var(--color-text-muted)", fontSize: 18, lineHeight: 1, cursor: "pointer" };
