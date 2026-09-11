import { useState } from "react";
import { useLocation } from "react-router-dom";
import { isEmployee } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { isIntranetPath } from "../../data/navMenus";
import chatIcon from "../../image/chatting_icon.webp";

// 인트라넷 오른쪽 위에 고정되는 사내 채팅 버튼. 직원·관리자에게만, 인트라넷 화면에서만 보인다.
// 아직 채팅 기능이 없어 누르면 안내 패널만 열린다. 채팅이 생기면 패널 내용을 교체한다.
export function IntranetChatButton() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);

  if (loading || !isEmployee(user) || !isIntranetPath(pathname)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "사내 채팅 닫기" : "사내 채팅 열기"}
        aria-expanded={open}
        title="사내 채팅"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          position: "fixed",
          top: 84,
          right: 20,
          zIndex: 95,
          width: 60,
          height: 60,
          padding: 0,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: hover || open ? "var(--color-surface)" : "color-mix(in srgb, var(--color-surface) 60%, transparent)",
          backdropFilter: "blur(6px)",
          WebkitBackdropFilter: "blur(6px)",
          border: "1px solid var(--color-border)",
          boxShadow: hover ? "0 10px 24px rgba(0, 0, 0, 0.18)" : "0 6px 16px rgba(0, 0, 0, 0.12)",
          transform: hover ? "scale(1.08)" : "scale(1)",
          transition: "transform 0.2s, box-shadow 0.2s, background-color 0.2s",
          cursor: "pointer",
        }}
      >
        <img src={chatIcon} alt="" width={40} height={40} style={{ display: "block" }} draggable={false} />
      </button>

      {open && (
        <section
          className="intranet-chat-panel"
          aria-label="사내 채팅"
          style={{
            position: "fixed",
            top: 152,
            right: 20,
            zIndex: 95,
            width: 320,
            maxWidth: "calc(100vw - 40px)",
            borderRadius: 14,
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-surface)",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.16)",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", borderBottom: "1px solid var(--color-border)" }}>
            <strong style={{ fontSize: 14, color: "var(--color-text)" }}>사내 채팅</strong>
            <button type="button" onClick={() => setOpen(false)} aria-label="닫기" style={{ border: "none", background: "transparent", color: "var(--color-text-muted)", fontSize: 18, cursor: "pointer", lineHeight: 1 }}>
              ×
            </button>
          </div>
          <div style={{ padding: "28px 16px", textAlign: "center", color: "var(--color-text-muted)", fontSize: 13, lineHeight: 1.6 }}>
            사내 채팅은 준비 중입니다.
            <br />
            직원끼리 바로 대화할 수 있는 기능이 곧 추가됩니다.
          </div>
        </section>
      )}
    </>
  );
}
