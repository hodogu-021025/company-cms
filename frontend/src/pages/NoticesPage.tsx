import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { isIntranetPath } from "../data/navMenus";
import { fetchNoticePage, type NoticeScope } from "../api/notices";
import { isEmployee, type PageResponse, type PostSummary, type PostTag } from "../api/types";
import { POST_TAGS } from "../data/postTags";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { ChatIcon } from "../components/intranet/ChatIcon";
import { Pagination } from "../components/Pagination";
import { usePageParam } from "../lib/paging";
import { NewBadge, PostTagBadge, TeamBadge } from "../components/PostTagBadge";

import { LogoLoader } from "../components/LogoLoader";
import { EmptyStateCard } from "../components/EmptyStateCard";
// 공지 탭. 전체가 기본이고 공지 / 중요 / 이벤트 말머리로 좁힐 수 있다. URL 의 ?tab= 에 남는다.
// 공지 범위 탭 (직원·관리자에게만). 전체 공지는 모두에게, 팀 공지는 본인 부서(관리자는 모든 부서) 것만. URL 의 ?scope= 에 남는다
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
  const tag = activeTab.tag;
  // 공지 범위는 직원·관리자에게만 있다. 그 밖(비회원·회원)은 서버가 어차피 전체 공지만 준다
  const scope: NoticeScope | undefined = isEmployee(user) ? (searchParams.get("scope") === "team" ? "team" : "all") : undefined;
  function switchScope(key: NoticeScope) {
    setSearchParams((prev) => {
      if (key === "all") prev.delete("scope");
      else prev.set("scope", key);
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
  // 같은 화면을 공개 사이트(/notices)와 인트라넷(/intranet/notices)이 함께 쓴다. 상세 링크만 다르다.
  const { pathname } = useLocation();
  const detailBase = isIntranetPath(pathname) ? "/board" : "/notices";
  // 현재 페이지는 URL(?page=)에 둔다. 10개씩 끊어 읽는다.
  const { page, goToPage } = usePageParam();
  // 어떤 탭·페이지의 결과인지 key 를 함께 두어, 탭을 바꾸면 이전 결과 대신 로딩 아이콘을 보인다
  const [loaded, setLoaded] = useState<{ key: string; page: PageResponse<PostSummary> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${scope ?? "-"}|${tag ?? "all"}|${page}`;

  useEffect(() => {
    let cancelled = false;
    fetchNoticePage(page, tag ?? undefined, undefined, scope)
      .then((res) => !cancelled && setLoaded({ key, page: res }))
      .catch(() => !cancelled && setError("공지사항을 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, [page, tag, scope, key]);
  const result = loaded?.key === key ? loaded.page : null;

  const posts = result?.content ?? null;

  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <h1>공지사항</h1>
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

        {/* 전체 / 공지 / 중요 / 이벤트 탭 */}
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

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {posts === null && !error && <LogoLoader />}

        {posts !== null && posts.length > 0 && (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {posts.map((post) => (
              <li key={post.id} style={{ borderBottom: "1px solid var(--color-border)", padding: "12px 0" }}>
                <Link to={`${detailBase}/${post.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                  <strong>
                    {post.pinned && <ChatIcon name="pin" size={14} label="고정" style={{ verticalAlign: "-2px", marginRight: 5 }} />}
                    <PostTagBadge tag={post.tag} /> {post.team && <TeamBadge team={post.team} />}
                    {post.title}
                    {post.unread && <NewBadge />}
                  </strong>
                  {post.summary && (
                    <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--color-text-muted)" }}>
                      {post.summary}
                    </p>
                  )}
                </Link>
                <div style={{ fontSize: 13, color: "var(--color-text-muted)", marginTop: 6 }}>
                  {post.authorName} · 조회 {post.viewCount}
                </div>
              </li>
            ))}
          </ul>
        )}
        {/* 빈 목록은 다른 화면과 같은 빈 상태 카드 */}
        {posts !== null && posts.length === 0 && <EmptyStateCard>{scope === "team" ? "우리 팀 공지가 없습니다." : "등록된 공지사항이 없습니다."}</EmptyStateCard>}
        {result && <Pagination page={result.page} totalPages={result.totalPages} onChange={goToPage} />}
      </div>
    </div>
  );
}
