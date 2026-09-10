import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

const ITEMS = [
  { label: "문의 관리", to: "/admin/inquiries" },
  { label: "계정 관리", to: "/admin/users" },
  { label: "챗봇 질문", to: "/admin/chat-questions" },
];

// 관리자 전용 헤더 드롭다운 "관리 ▾". 클릭이나 호버로 열리고, 바깥 클릭·Esc·항목 선택 시 닫힌다.
export function AdminMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const active = ITEMS.some((item) => pathname.startsWith(item.to));

  useEffect(() => {
    if (!open) return;
    function onMouseDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} style={{ position: "relative" }} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          padding: "6px 4px",
          fontSize: "14px",
          fontWeight: active ? 700 : 500,
          color: active ? "var(--color-text)" : "var(--color-text-muted)",
          background: "transparent",
          border: "none",
          cursor: "pointer",
        }}
      >
        관리
        <span style={{ fontSize: 14, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}>▾</span>
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: "absolute",
            top: "100%",
            right: 0,
            zIndex: 120,
            paddingTop: 6,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              minWidth: 130,
              backgroundColor: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              borderRadius: 10,
              boxShadow: "0 8px 20px rgba(0, 0, 0, 0.08)",
              overflow: "hidden",
            }}
          >
            {ITEMS.map((item) => {
              const current = pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--color-button-bg)")}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                  style={{
                    padding: "9px 14px",
                    fontSize: 13,
                    fontWeight: current ? 700 : 500,
                    color: current ? "var(--color-primary)" : "var(--color-text)",
                    textDecoration: "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
