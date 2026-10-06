import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { selectStyle } from "../styles/shared";

// 헤더의 "관리 ▾" 메뉴와 같은 모양의 드롭다운 선택 상자. 누르면 아래에 카드가 뜨고 항목을 고르면 닫힌다.
// 바깥 클릭·Esc 로 닫힌다. 브라우저 기본 <select> 대신 쓰며 값은 부모가 들고 있다.
export interface SelectMenuOption<T extends string> {
  value: T;
  label: string;
  // 지정하면 그 항목의 글자색 (상태처럼 색으로 구분하는 값). 고른 값은 상자에도 같은 색·굵은 글씨로 보인다
  color?: string;
}

export function SelectMenu<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  minWidth = 160,
  disabled = false,
  size = "default",
}: {
  value: T;
  options: SelectMenuOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  minWidth?: number;
  disabled?: boolean;
  // small: 표의 한 줄 안에서 옆의 작은 버튼(잠금·삭제 등)과 같은 높이로 쓸 때
  size?: "default" | "small";
}) {
  const small = size === "small";
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // 목록이 화면 오른쪽 밖으로 나가면(표의 오른쪽 끝 열, 좁은 화면) 상자 오른쪽 끝에 맞춰 연다
  const [alignRight, setAlignRight] = useState(false);

  useLayoutEffect(() => {
    if (!open) {
      setAlignRight(false);
      return;
    }
    const root = rootRef.current;
    const list = listRef.current;
    if (!root || !list) return;
    const viewport = document.documentElement.clientWidth || window.innerWidth;
    setAlignRight(root.getBoundingClientRect().left + list.offsetWidth > viewport - 8);
  }, [open]);
  const current = options.find((option) => option.value === value);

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
    <div ref={rootRef} style={{ position: "relative", display: "inline-block" }}>
      <button
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${ariaLabel}-listbox` : undefined}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          ...selectStyle,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: small ? 6 : 8,
          minWidth,
          ...(small ? { padding: "4px 8px", fontSize: 12, borderRadius: 6 } : {}),
          fontFamily: "inherit",
          textAlign: "left",
          cursor: disabled ? "default" : "pointer",
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <span style={current?.color ? { color: current.color, fontWeight: 700 } : undefined}>{current?.label ?? ""}</span>
        <span aria-hidden style={{ fontSize: small ? 10 : 12, color: "var(--color-text-muted)", transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}>
          ▾
        </span>
      </button>

      {open && (
        <div style={{ position: "absolute", top: "100%", ...(alignRight ? { right: 0 } : { left: 0 }), zIndex: 120, paddingTop: 6 }}>
          <ul
            ref={listRef}
            id={`${ariaLabel}-listbox`}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              listStyle: "none",
              margin: 0,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              minWidth,
              backgroundColor: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              borderRadius: 10,
              boxShadow: "0 8px 20px rgba(0, 0, 0, 0.08)",
              // 항목이 많으면(시간 24개 등) 카드 안에서 스크롤한다
              maxHeight: 280,
              overflowY: "auto",
            }}
          >
            {options.map((option) => {
              const selected = option.value === value;
              return (
                <li key={option.value} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--color-button-bg)")}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                    style={{
                      width: "100%",
                      padding: small ? "7px 12px" : "9px 14px",
                      fontSize: small ? 12 : 13,
                      fontFamily: "inherit",
                      fontWeight: selected ? 700 : 500,
                      color: option.color ?? (selected ? "var(--color-primary)" : "var(--color-text)"),
                      textAlign: "left",
                      whiteSpace: "nowrap",
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    {option.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
