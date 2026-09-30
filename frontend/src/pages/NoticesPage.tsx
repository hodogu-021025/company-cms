import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchNoticePage, fetchNoticeTeams, type NoticeScope } from "../api/notices";
import { isEmployee, type PageResponse, type PostSummary, type PostTag } from "../api/types";
import { POST_TAGS } from "../data/postTags";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { ChatIcon } from "../components/intranet/ChatIcon";
import { Pagination } from "../components/Pagination";
import { usePageParam } from "../lib/paging";
import { formatDateTime } from "../lib/format";
import { CommentCount, NewBadge, PostTagBadge, TeamBadge } from "../components/PostTagBadge";

import { LogoLoader } from "../components/LogoLoader";
import { EmptyStateCard } from "../components/EmptyStateCard";
import { ListSearchForm } from "../components/ListSearchForm";
// 공지 탭. 전체 공지에서는 공지 / 중요 / 이벤트 말머리로 좁힐 수 있다 (URL 의 ?tab=).
// 팀 공지에서는 말머리 대신 팀(부서)으로 좁힌다 (URL 의 ?team=). 직원은 모든 팀의 공지를 볼 수 있다.
// 공지 범위 탭 (직원·관리자에게만): 전체 공지 / 팀 공지. URL 의 ?scope= 에 남는다
const SCOPE_TABS: { key: NoticeScope; label: string }[] = [
  { key: "all", label: "전체 공지" },
  { key: "team", label: "팀 공지" },
];

const NOTICE_TABS: { key: string; tag: PostTag | null; label: string }[] = [
  { key: "all", tag: null, label: "전체" },
  { key: "notice", tag: "NOTICE", label: POST_TAGS.NOTICE.label },
  { key: "important", tag: "IMPORTANT", label: POST_TAGS.IMPORTANT.label },
  { key: "event", tag: "EVENT", label: POST_TAGS.EVENT.label },
];

export function NoticesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = NOTICE_TABS.find((tab) => tab.key === searchParams.get("tab")) ?? NOTICE_TABS[0];
  // 공지 범위는 직원·관리자에게만 있다. 그 밖(비회원·회원)은 서버가 어차피 전체 공지만 준다
  const scope: NoticeScope | undefined = isEmployee(user) ? (searchParams.get("scope") === "team" ? "team" : "all") : undefined;
  const teamScope = scope === "team";
  // 팀 공지에서는 말머리로 거르지 않고 팀으로 거른다
  const tag = teamScope ? null : activeTab.tag;
  const team = teamScope ? searchParams.get("team") ?? "" : "";
  // 팀 공지 탭의 팀 목록 (처음 팀 공지를 열 때 한 번 읽는다)
  const [teams, setTeams] = useState<string[] | null>(null);
  useEffect(() => {
    if (!teamScope || teams !== null) return;
    let cancelled = false;
    fetchNoticeTeams()
      .then((names) => !cancelled && setTeams(names))
      .catch(() => !cancelled && setTeams([]));
    return () => {
      cancelled = true;
    };
  }, [teamScope, teams]);
  function switchScope(key: NoticeScope) {
    setSearchParams((prev) => {
      if (key === "all") prev.delete("scope");
      else prev.set("scope", key);
      // 범위를 바꾸면 말머리·팀 선택은 처음부터
      prev.delete("tab");
      prev.delete("team");
      prev.delete("page");
      return prev;
    });
  }
  function switchTeam(name: string) {
    setSearchParams((prev) => {
      if (name === "") prev.delete("team");
      else prev.set("team", name);
      prev.delete("page");
      return prev;
    });
  }
  function switchTab(key: string) {
    setSearchParams((prev) => {
      if (key === NOTICE_TABS[0].key) prev.delete("tab");
      else prev.set("tab", key);
      prev.delete("page"); // 탭을 바꾸면 첫 페이지부터
      return prev;
    });
  }
  // 공지 상세는 인트라넷 글 상세(/board/:id)에서 본다
  const detailBase = "/board";
  // 현재 페이지는 URL(?page=)에 둔다. 10개씩 끊어 읽는다.
  const { page, goToPage } = usePageParam();
  // 검색어는 주소(?q=)에 둔다. 범위·말머리·팀 탭을 바꿔도 검색어는 그대로다
  const q = searchParams.get("q") ?? "";
  function search(query: string) {
    setSearchParams((prev) => {
      if (query) prev.set("q", query);
      else prev.delete("q");
      prev.delete("page");
      return prev;
    });
  }
  // 어떤 탭·페이지의 결과인지 key 를 함께 두어, 탭을 바꾸면 이전 결과 대신 로딩 아이콘을 보인다
  const [loaded, setLoaded] = useState<{ key: string; page: PageResponse<PostSummary> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${scope ?? "-"}|${tag ?? "all"}|${team}|${page}|${q}`;

  useEffect(() => {
    let cancelled = false;
    fetchNoticePage(page, tag ?? undefined, undefined, scope, team || undefined, q || undefined)
      .then((res) => !cancelled && setLoaded({ key, page: res }))
      .catch(() => !cancelled && setError("공지사항을 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, [page, tag, scope, team, q, key]);
  const result = loaded?.key === key ? loaded.page : null;

  const posts = result?.content ?? null;

  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <h1>공지사항</h1>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
          {/* 검색창은 "공지 작성" 왼쪽 */}
          <ListSearchForm value={q} onSearch={search} label="공지사항" />
          {/* 공지는 여기서만 쓴다. 글쓰기 화면이 카테고리를 공지사항으로 고정한 채 열린다 */}
          {isEmployee(user) && (
            <Link
              to={`/board/new?category=notice${tag ? `&tag=${tag}` : ""}`}
              className="outline-primary-button"
              style={{
                padding: "10px 20px",
                fontSize: 14,
                fontWeight: 600,
                color: "var(--color-primary)",
                backgroundColor: "transparent",
                border: "1px solid var(--color-primary)",
                borderRadius: 8,
                textDecoration: "none",
                whiteSpace: "nowrap",
              }}
            >
              공지 작성
            </Link>
          )}
          </div>
        </div>

        {/* 전체 공지 / 팀 공지 (직원·관리자에게만) */}
        {scope !== undefined && (
          <div role="tablist" aria-label="공지 범위" className="notice-scope" style={{ display: "inline-grid", gridTemplateColumns: `repeat(${SCOPE_TABS.length}, 1fr)`, position: "relative", padding: 4, marginBottom: 12, borderRadius: 10, backgroundColor: "var(--color-button-bg)" }}>
            {/* 골라진 칸 뒤의 흰 판. 탭을 바꾸면 이 판이 옆 칸으로 미끄러진다 (칸 폭이 같아 translateX 로 옮긴다) */}
            <span
              aria-hidden="true"
              className="notice-scope-thumb"
              style={{
                position: "absolute",
                top: 4,
                bottom: 4,
                left: 4,
                width: `calc((100% - 8px) / ${SCOPE_TABS.length})`,
                borderRadius: 8,
                backgroundColor: "var(--color-surface)",
                boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
                transform: `translateX(${SCOPE_TABS.findIndex((tab) => tab.key === scope) * 100}%)`,
              }}
            />
            {SCOPE_TABS.map((tab) => {
              const selected = tab.key === scope;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => switchScope(tab.key)}
                  className="notice-scope-tab"
                  style={{
                    position: "relative",
                    padding: "7px 16px",
                    fontSize: 13,
                    fontWeight: 600,
                    fontFamily: "inherit",
                    color: selected ? "var(--color-text)" : "var(--color-text-muted)",
                    background: "transparent",
                    border: "none",
                    borderRadius: 8,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {/* 팀 공지: 전체 / 팀별 탭 (말머리 대신, 서버가 정한 부서 순서). 좁은 화면에서는 다음 줄로 넘어간다
            (가로 스크롤을 두면 탭 밑줄이 1px 삐져나와 세로 스크롤바까지 생긴다) */}
        {teamScope && (
          <div role="tablist" aria-label="팀" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8, borderBottom: "1px solid var(--color-border)" }}>
            {[{ key: "", label: "전체" }, ...(teams ?? []).map((name) => ({ key: name, label: name }))].map((tab) => {
              const selected = tab.key === team;
              return (
                <button
                  key={tab.key || "all"}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => switchTeam(tab.key)}
                  style={{
                    padding: "10px 16px",
                    fontSize: 14,
                    fontWeight: selected ? 700 : 500,
                    fontFamily: "inherit",
                    color: selected ? "var(--color-primary)" : "var(--color-text-muted)",
                    background: "transparent",
                    border: "none",
                    borderBottom: `2px solid ${selected ? "var(--color-primary)" : "transparent"}`,
                    marginBottom: -1,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {/* 전체 공지: 전체 / 공지 / 중요 / 이벤트 탭 */}
        {!teamScope && (
        <div role="tablist" aria-label="공지 종류" style={{ display: "flex", gap: 4, marginBottom: 8, borderBottom: "1px solid var(--color-border)" }}>
          {NOTICE_TABS.map((tab) => {
            const selected = tab.key === activeTab.key;
            const color = (tab.tag && POST_TAGS[tab.tag].color) || "var(--color-primary)";
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => switchTab(tab.key)}
                style={{
                  padding: "10px 16px",
                  fontSize: 14,
                  fontWeight: selected ? 700 : 500,
                  fontFamily: "inherit",
                  color: selected ? color : "var(--color-text-muted)",
                  background: "transparent",
                  border: "none",
                  borderBottom: `2px solid ${selected ? color : "transparent"}`,
                  marginBottom: -1,
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        )}

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {posts === null && !error && <LogoLoader />}

        {posts !== null && posts.length > 0 && (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {posts.map((post) => (
              <li key={post.id} style={{ borderBottom: "1px solid var(--color-border)", padding: "12px 0" }}>
                <Link to={`${detailBase}/${post.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                  {/* 게시판 목록처럼 말머리 카드(와 팀·고정 표시)는 제목 위 한 줄에 */}
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                    <PostTagBadge tag={post.tag} />
                    {post.team && <TeamBadge team={post.team} />}
                    {post.pinned && <ChatIcon name="pin" size={14} label="고정" />}
                  </div>
                  <strong>
                    {post.title}
                    <CommentCount count={post.commentCount} />
                    {post.unread && <NewBadge />}
                  </strong>
                  {post.summary && (
                    <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--color-text-muted)" }}>
                      {post.summary}
                    </p>
                  )}
                </Link>
                <div style={{ fontSize: 13, color: "var(--color-text-muted)", marginTop: 6 }}>
                  {post.authorName}
                  {post.publishedAt && ` · ${formatDateTime(post.publishedAt)}`} · 조회 {post.viewCount}
                </div>
              </li>
            ))}
          </ul>
        )}
        {/* 빈 목록은 다른 화면과 같은 빈 상태 카드 */}
        {posts !== null && posts.length === 0 && (
          <EmptyStateCard>
            {q ? `"${q}"에 맞는 공지가 없습니다.` : scope === "team" ? (team ? `${team} 공지가 없습니다.` : "팀 공지가 없습니다.") : "등록된 공지사항이 없습니다."}
          </EmptyStateCard>
        )}
        {result && <Pagination page={result.page} totalPages={result.totalPages} onChange={goToPage} />}
      </div>
    </div>
  );
}
