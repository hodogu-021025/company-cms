import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { formatDate } from "../../lib/format";
import { holidayName, useHolidays } from "../../api/holidays";
import { useHourTick } from "../../lib/useHourTick";
import { ErrorRetry } from "../../components/ErrorRetry";
import { Link } from "react-router-dom";
import { fetchBoardPosts, fetchNoticePreview } from "../../api/notices";
import { SCHEDULE_TYPE_COLOR, SCHEDULE_TYPE_LABEL, chipBackground, fetchSchedules, formatHourRange, ownerLabel, toDateKey, type Schedule } from "../../api/schedules";
import { useAuth } from "../../auth/AuthContext";
import type { PostSummary } from "../../api/types";
import { CommentCount, NewBadge, PostTagBadge, TeamBadge } from "../../components/PostTagBadge";
import { displayAuthor } from "../../data/postTags";
import { EmptyStateCard } from "../../components/EmptyStateCard";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { panelCardStyle } from "../../styles/shared";

// 인트라넷 메인: 위에서부터 공지사항 → 최근 게시글 → 이번 주 일정. 각 칸은 해당 메뉴로 가는 "더 보기"를 둔다.
const PREVIEW_COUNT = 5;

// 목록 하나를 읽는다. 칸마다 따로 읽어 하나가 실패해도 나머지는 보이고, 실패한 칸만 다시 시도할 수 있다
function usePreview(load: () => Promise<PostSummary[]>) {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    load()
      .then((list) => !cancelled && setPosts(list))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
    // load 는 화면이 처음 그릴 때 정해진 함수라 다시 읽을 때(attempt)만 부른다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { posts, failed, retry };
}

export function IntranetHomePage() {
  const { user } = useAuth();
  // 공지는 전체 공지 / 우리 팀 공지를 따로 보여준다 (팀 공지 칸은 본인 부서 것만: myTeam)
  const notices = usePreview(() => fetchNoticePreview(PREVIEW_COUNT, "all"));
  const teamNotices = usePreview(() => fetchNoticePreview(PREVIEW_COUNT, "team"));
  // 게시판은 일반게시판 / 익명게시판을 따로 보여준다
  const generalPosts = usePreview(() => fetchBoardPosts(PREVIEW_COUNT, "GENERAL"));
  const anonymousPosts = usePreview(() => fetchBoardPosts(PREVIEW_COUNT, "ANONYMOUS"));
  // 부서가 없으면 팀 공지가 비어 있는 이유가 다르다 (공지가 없는 게 아니라 볼 팀이 없다)
  const noDepartment = !!user && !user.department;

  return (
    <div>
      <Header />
      {/* 위 여백 32px 는 왼쪽 알림·오늘 할 일 카드(.today-stack top)와 윗줄을 맞추는 값이라 바꾸지 않는다 */}
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px", display: "flex", flexDirection: "column", gap: 16 }}>

        {/* 공지는 카드 하나 안에서 왼쪽 전체 공지 / 오른쪽 팀 공지 두 열. 게시글 카드와 같은 얼개이되, 두 열이 무엇인지 소제목으로 알린다 */}
        <Section title="공지사항" moreTo="/intranet/notices">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 24 }}>
            <div aria-label="전체 공지" style={columnStyle}>
              <h3 style={columnTitleStyle}>전체 공지</h3>
              <PreviewList state={notices} emptyText="등록된 공지사항이 없습니다." />
            </div>
            <div aria-label="팀 공지" style={columnStyle}>
              <h3 style={columnTitleStyle}>팀 공지</h3>
              <PreviewList state={teamNotices} emptyText={noDepartment ? "부서가 배정되지 않아 팀 공지가 없습니다." : "우리 팀 공지가 없습니다."} />
            </div>
          </div>
        </Section>

        {/* 게시글은 카드 하나 안에서 왼쪽 일반 / 오른쪽 익명 두 열로 나눈다. 글마다 태그 배지가 붙어 소제목은 두지 않는다 */}
        <Section title="게시글" moreTo="/board">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 24 }}>
            <div aria-label="일반게시판" style={columnStyle}>
              <PreviewList state={generalPosts} emptyText="등록된 게시글이 없습니다." />
            </div>
            <div aria-label="익명게시판" style={columnStyle}>
              <PreviewList state={anonymousPosts} emptyText="등록된 게시글이 없습니다." />
            </div>
          </div>
        </Section>

        <Section title="이번 주 일정" moreTo="/intranet/schedule">
          <WeekSchedule />
        </Section>
      </div>
    </div>
  );
}

function Section({ title, moreTo, children }: { title: string; moreTo: string; children: ReactNode }) {
  return (
    <section style={{ ...panelCardStyle, padding: "16px 20px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16, color: "var(--color-text)" }}>{title}</h2>
        <Link to={moreTo} style={{ fontSize: 13, color: "var(--color-primary)", textDecoration: "none", fontWeight: 600 }}>
          더 보기 ›
        </Link>
      </div>
      {children}
    </section>
  );
}

// 한 칸의 목록: 읽는 중이면 로더, 실패하면 그 칸만 오류와 다시 시도
function PreviewList({ state, emptyText }: { state: ReturnType<typeof usePreview>; emptyText: string }) {
  if (state.failed) return <ErrorRetry message="불러오지 못했습니다." onRetry={state.retry} style={{ margin: "6px 0" }} />;
  if (state.posts === null) return <LogoLoader />;
  return <PostRows posts={state.posts} emptyText={emptyText} />;
}

function PostRows({ posts, emptyText }: { posts: PostSummary[]; emptyText: string }) {
  if (posts.length === 0) {
    // 일정·왼쪽 카드들과 같은 빈 상태 상자
    // 두 열 카드에서 한쪽만 비었을 때 옆 열의 목록 높이만큼 늘어난다 (열이 flex column 이라 flex: 1 로 채운다)
    return <EmptyStateCard compact style={{ flex: 1 }}>{emptyText}</EmptyStateCard>;
  }
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {posts.map((post) => (
        <li key={post.id} style={{ borderTop: "1px solid var(--color-border)" }}>
          <Link to={`/board/${post.id}`} className="intranet-row" style={rowStyle}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              {post.pinned && <span style={{ fontSize: 11, fontWeight: 700, color: "var(--color-primary)" }}>고정</span>}
              <PostTagBadge tag={post.tag} size={12} />
              {post.team && <TeamBadge team={post.team} size={11} />}
              <span className="intranet-row-title" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--color-text)" }}>{post.title}</span>
              <CommentCount count={post.commentCount} />
              {post.unread && <NewBadge />}
            </span>
            <span style={{ flexShrink: 0, fontSize: 12, color: "var(--color-text-muted)" }}>
              {displayAuthor(post.tag, post.authorName)} · {post.publishedAt ? formatDate(post.publishedAt) : "-"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// 이번 주(월~일) 일정. 날짜 칸마다 일정 제목을 최대 2개 보여주고, 누르면 아래에 그 날의 세부 일정이 펼쳐진다.
function WeekSchedule() {
  const { user } = useAuth();
  const myUserId = user?.userId ?? null;
  // 정각마다 다시 그려, 화면을 켜 둔 채 자정이 지나면 오늘 표시와 이번 주가 바뀐다 (왼쪽 오늘 할 일 카드와 같은 방식)
  const today = new Date(useHourTick());
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
  const labels = ["월", "화", "수", "목", "금", "토", "일"];
  const from = toDateKey(days[0]);
  const to = toDateKey(days[6]);
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    fetchSchedules(from, to)
      .then((list) => !cancelled && setSchedules(list))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [from, to, attempt]);
  // 주가 해를 넘기면 두 해의 공휴일을 읽는다
  useHolidays([days[0].getFullYear(), days[6].getFullYear()]);

  const todayKey = toDateKey(today);
  // 띠에서 고른 날. 처음엔 오늘이고, 다른 날을 누르면 아래 세부 목록이 그 날로 바뀐다 (일정 페이지로 나가지 않는다).
  const [selectedKey, setSelectedKey] = useState(todayKey);
  // 자정이 지나 오늘이 바뀌면 고른 날도 새 오늘로 옮긴다
  const [shownToday, setShownToday] = useState(todayKey);
  if (shownToday !== todayKey) {
    setShownToday(todayKey);
    setSelectedKey(todayKey);
  }
  const selectedIndex = Math.max(0, days.findIndex((d) => toDateKey(d) === selectedKey));
  const selectedItems = (schedules ?? []).filter((s) => s.date === selectedKey);
  const selectedDate = days[selectedIndex];
  const selectedLabel = selectedKey === todayKey ? "오늘" : `${selectedDate.getMonth() + 1}월 ${selectedDate.getDate()}일 (${labels[selectedIndex]})`;

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 6 }}>
        {days.map((d, i) => {
          const key = toDateKey(d);
          const isToday = key === todayKey;
          const isSelected = key === selectedKey;
          const items = (schedules ?? []).filter((s) => s.date === key);
          const holiday = holidayName(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedKey(key)}
              aria-pressed={isSelected}
              aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일${holiday ? ` ${holiday}` : ""} 일정 보기`}
              title={holiday ?? undefined}
              style={{
                padding: "6px 4px",
                borderRadius: 8,
                textAlign: "center",
                font: "inherit",
                cursor: "pointer",
                border: `1px solid ${isSelected ? "var(--color-primary)" : "var(--color-border)"}`,
                backgroundColor: isSelected ? "rgba(37, 99, 235, 0.08)" : "transparent",
                minWidth: 0,
                transition: "border-color 0.15s, background-color 0.15s",
              }}
            >
              <div style={{ fontSize: 11, color: i >= 5 || holiday ? "var(--color-danger)" : "var(--color-text-muted)" }}>{labels[i]}</div>
              {/* 오늘은 고르지 않았어도 숫자 색으로 표시한다. 공휴일은 빨간 숫자에 이름을 작게 붙인다 */}
              <div style={{ fontSize: 14, fontWeight: isToday ? 800 : 600, color: isToday ? "var(--color-primary)" : holiday ? "var(--color-danger)" : "var(--color-text)" }}>{d.getDate()}</div>
              {holiday && (
                <div style={{ fontSize: 10, fontWeight: 600, color: "var(--color-danger)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{holiday}</div>
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: items.length > 0 ? 4 : 0 }}>
                {items.slice(0, 2).map((s) => (
                  <span key={s.id} style={{ fontSize: 10, lineHeight: "14px", padding: "0 4px", borderRadius: 3, color: "#fff", backgroundColor: chipBackground(SCHEDULE_TYPE_COLOR[s.type]), overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {s.title}
                  </span>
                ))}
                {items.length > 2 && <span style={{ fontSize: 10, color: "var(--color-text-muted)" }}>+{items.length - 2}</span>}
              </div>
            </button>
          );
        })}
      </div>
      {/* 고른 날의 일정을 아래에 시간·종류·제목·내용을 풀어서 보여준다. 항목을 누르면 일정 페이지에서 편집할 수 있다 */}
      {failed && <ErrorRetry message="일정을 불러오지 못했습니다." onRetry={() => setAttempt((n) => n + 1)} style={{ margin: "12px 0 0" }} />}
      {!failed && schedules !== null && (selectedItems.length > 0 ? (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--color-text)", marginBottom: 6 }}>{selectedLabel} 일정 {selectedItems.length}건</div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            {selectedItems.map((s) => (
              <li key={s.id}>
                <Link
                  to="/intranet/schedule"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    padding: "8px 10px",
                    borderRadius: 8,
                    borderLeft: `3px solid ${SCHEDULE_TYPE_COLOR[s.type]}`,
                    backgroundColor: `color-mix(in srgb, ${SCHEDULE_TYPE_COLOR[s.type]} 10%, var(--color-surface))`,
                    textDecoration: "none",
                    color: "var(--color-text)",
                  }}
                >
                  {/* 왼쪽: 시간, 그 아래 일정 종류 */}
                  <span style={{ flexShrink: 0, minWidth: 92, display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{formatHourRange(s.startHour, s.endHour)}</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: SCHEDULE_TYPE_COLOR[s.type] }}>{SCHEDULE_TYPE_LABEL[s.type]}</span>
                  </span>
                  <span style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title}</span>
                    {s.description && <span style={{ fontSize: 12, color: "var(--color-text-muted)", whiteSpace: "pre-wrap" }}>{s.description}</span>}
                    {ownerLabel(s, myUserId) && <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>{ownerLabel(s, myUserId)}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        // 왼쪽 카드들(알림·오늘 할 일)의 빈 상태와 같은 상자
        <EmptyStateCard compact style={{ marginTop: 12 }}>
          {schedules.length === 0 ? "이번 주에 등록된 일정이 없습니다." : selectedKey === todayKey ? "오늘은 등록된 일정이 없습니다." : `${selectedLabel}에는 등록된 일정이 없습니다.`}
        </EmptyStateCard>
      ))}
    </div>
  );
}

// 두 열 카드의 열: 세로로 쌓고, 빈 상태 카드가 옆 열 높이까지 늘어날 수 있게 flex column
const columnStyle: CSSProperties = { display: "flex", flexDirection: "column", minWidth: 0 };
// 공지 카드 안의 두 열 소제목 (전체 공지 / 팀 공지)
const columnTitleStyle: CSSProperties = { margin: "0 0 6px", fontSize: 13, fontWeight: 700, color: "var(--color-text-muted)" };

const rowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  padding: "7px 4px",
  fontSize: 13,
  textDecoration: "none",
};
