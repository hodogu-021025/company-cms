import { Component, type ErrorInfo, type ReactNode } from "react";

// 화면을 그리다 예상 못 한 오류가 나면, 사이트 전체가 하얗게 비는 대신 안내와 새로고침 버튼을 보여 준다.
// resetKey(경로)가 바뀌면 오류 상태를 풀어, 다른 메뉴로 옮기면 그 화면은 다시 정상으로 그린다
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null; key?: string }> {
  state: { error: Error | null; key?: string } = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(props: { resetKey?: string }, state: { error: Error | null; key?: string }) {
    if (props.resetKey !== state.key) return { error: null, key: props.resetKey };
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("화면 오류", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ maxWidth: 480, margin: "96px auto", padding: "0 24px", textAlign: "center" }}>
        <h1 style={{ margin: "0 0 10px", fontSize: 22, color: "var(--color-text)" }}>화면을 표시하는 중 문제가 생겼습니다</h1>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
          잠시 후 다시 시도해 주세요. 계속되면 새로고침하거나 홈으로 이동해 주세요.
        </p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
          <button type="button" onClick={() => window.location.reload()} style={{ ...buttonStyle, backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", border: "none" }}>
            새로고침
          </button>
          {/* 라우터 밖에서도 쓰일 수 있어 Link 대신 일반 링크로 연다 */}
          <a href="/" style={{ ...buttonStyle, backgroundColor: "var(--color-surface)", color: "var(--color-text)", textDecoration: "none" }}>
            홈으로
          </a>
        </div>
      </div>
    );
  }
}

const buttonStyle = {
  padding: "10px 18px",
  fontSize: 14,
  fontWeight: 600,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  cursor: "pointer",
  fontFamily: "inherit",
} as const;
