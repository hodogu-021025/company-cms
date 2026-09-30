import { useEffect, useState, type MouseEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { PageResponse, PostSummary, PostTag } from "../api/types";
import { fetchBoardPage } from "../api/notices";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { Pagination } from "../components/Pagination";
import { usePageParam } from "../lib/paging";
import { formatDateTime } from "../lib/format";
import { hoverLinkCardStyle } from "../styles/shared";
import { CommentCount, PostTagBadge } from "../components/PostTagBadge";
import { POST_TAGS, displayAuthor } from "../data/postTags";

import { LogoLoader } from "../components/LogoLoader";
import { EmptyStateCard } from "../components/EmptyStateCard";
import { ListSearchForm } from "../components/ListSearchForm";
const cardStyle = hoverLinkCardStyle;

function hoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-primary)";
  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.06)";
}
function unhoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-border)";
  e.currentTarget.style.boxShadow = "none";
}

// 게시판 탭. URL 의 ?tab= 으로 기억해 상세를 봤다가 돌아와도 같은 탭이다 (기본 일반게시판)
const BOARD_TABS: { key: string; tag: PostTag }[] = [
  { key: "general", tag: "GENERAL" },
  { key: "anonymous", tag: "ANONYMOUS" },
];

export function PostListPage() {
  const { loading: authLoading, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = BOARD_TABS.find((tab) => tab.key === searchParams.get("tab")) ?? BOARD_TABS[0];
  const tag = activeTab.tag;
  function switchTab(key: string) {
    setSearchParams((prev) => {
      if (key === BOARD_TABS[0].key) prev.delete("tab");
      else prev.set("tab", key);
      prev.delete("page"); // 탭을 바꾸면 첫 페이지부터
      return prev;
    });
  }
  // 게시판 카테고리(slug=employee-board)의 글만 10개씩 번호 페이지로 보여준다. 공지는 공지사항 목록에서 따로 본다.
  // 현재 페이지는 URL(?page=)에 둔다. 상세를 봤다가 뒤로 가도 같은 페이지로 돌아온다.
  const { page, goToPage } = usePageParam();
  // 검색어는 주소(?q=)에 둔다. 상세를 봤다가 돌아와도 같은 검색 결과다 (탭을 바꿔도 검색어는 그대로)
  const q = searchParams.get("q") ?? "";
  function search(query: string) {
    setSearchParams((prev) => {
      if (query) prev.set("q", query);
      else prev.delete("q");
      prev.delete("page");
      return prev;
    });
  }
  // 어떤 조건(페이지·로그인 사용자)으로 받아온 결과인지 key를 함께 저장해, 현재 조건과 key가
  // 다르면 로딩 중으로 본다. 조건을 빠르게 바꿨을 때 늦게 도착한 이전 응답이 새 결과를 덮어쓰는 것도 cancelled로 막는다.
  const [result, setResult] = useState<{ key: string; page: PageResponse<PostSummary> | null; error: string | null } | null>(null);
  const key = `${tag}|${page}|${q}|${user?.userId ?? "anon"}`;

  useEffect(() => {
    // authLoading이 끝나기 전(=로그인 복원용 refresh 완료 전)에 조회하면
    // 아직 액세스 토큰이 없는 상태로 요청이 나가 권한별 카테고리/게시글이 덜 보인다.
    if (authLoading) return;
    let cancelled = false;
    fetchBoardPage(page, tag, undefined, q || undefined)
      .then((res) => !cancelled && setResult({ key, page: res, error: null }))
      .catch(() => !cancelled && setResult({ key, page: null, error: "게시글 목록을 불러오지 못했습니다." }));
    return () => {
      cancelled = true;
    };
  }, [authLoading, page, tag, q, key]);

  const loading = authLoading || result?.key !== key;
  const posts = loading ? [] : (result?.page?.content ?? []);
  const error = loading ? null : result?.error;

  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
          <h1 style={{ margin: 0 }}>게시판</h1>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            {/* 검색창은 "내 글" 왼쪽 */}
            <ListSearchForm value={q} onSearch={search} label="게시판" />
            {user && (
              <>
              <Link
                to="/board/my"
                style={{
                  padding: "10px 16px",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "var(--color-text)",
                  border: "1px solid var(--color-border)",
                  borderRadius: 8,
                  textDecoration: "none",
                  whiteSpace: "nowrap",
                }}
              >
                내 글
              </Link>
              <Link
                to={`/board/new?tag=${tag}`}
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
                글 작성
              </Link>
              </>
            )}
          </div>
        </div>

        {/* 일반게시판 / 익명게시판 탭. 각 탭은 자기 말머리 글만 보여준다 */}
        <div role="tablist" aria-label="게시판 종류" style={{ display: "flex", gap: 4, marginBottom: 20, borderBottom: "1px solid var(--color-border)" }}>
          {BOARD_TABS.map((tab) => {
            const selected = tab.key === activeTab.key;
            const color = POST_TAGS[tab.tag].color ?? "var(--color-primary)";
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
                {POST_TAGS[tab.tag].label}
              </button>
            );
          })}
        </div>

        {loading && <LogoLoader />}
        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}

        {!loading && !error && posts.length === 0 && (
          <EmptyStateCard>{q ? `"${q}"에 맞는 게시글이 없습니다.` : "등록된 게시글이 없습니다."}</EmptyStateCard>
        )}

        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          {posts.map((post) => (
            <li key={post.id}>
              <Link to={`/board/${post.id}`} style={cardStyle} onMouseEnter={hoverCard} onMouseLeave={unhoverCard}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  {/* 일반게시판 파란색, 익명게시판 빨간색 카드 */}
                  <PostTagBadge tag={post.tag} />
                  {post.pinned && (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: "var(--color-primary)",
                        border: "1px solid var(--color-primary)",
                        borderRadius: 999,
                        padding: "1px 8px",
                      }}
                    >
                      고정
                    </span>
                  )}
                </div>
                <strong style={{ fontSize: 16 }}>
                  {post.title}
                  <CommentCount count={post.commentCount} />
                </strong>
                {post.summary && (
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: 14,
                      color: "var(--color-text-muted)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {post.summary}
                  </p>
                )}
                <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 10 }}>
                  {displayAuthor(post.tag, post.authorName)}
                  {post.publishedAt && ` · ${formatDateTime(post.publishedAt)}`} · 조회 {post.viewCount}
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {!loading && result?.page && <Pagination page={result.page.page} totalPages={result.page.totalPages} onChange={goToPage} />}
      </div>
    </div>
  );
}
