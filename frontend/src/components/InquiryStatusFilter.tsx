import { useEffect, useRef, useState } from "react";
import type { InquiryStatus } from "../api/types";

const FILTERS: { label: string; value: InquiryStatus | null }[] = [
  { label: "최신순", value: null },
  { label: "대기중", value: "PENDING" },
  { label: "처리완료", value: "COMPLETED" },
];

interface InquiryStatusFilterProps {
  status: InquiryStatus | null;
  onChange: (status: InquiryStatus | null) => void;
}

export function InquiryStatusFilter({ status, onChange }: InquiryStatusFilterProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const currentLabel = FILTERS.find((filter) => filter.value === status)?.label ?? "최신순";

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "6px 12px",
          fontSize: 13,
          fontWeight: 600,
          color: "var(--color-text)",
          backgroundColor: "var(--color-button-bg)",
          border: "1px solid var(--color-border)",
          borderRadius: 999,
          cursor: "pointer",
        }}
      >
        {currentLabel}
        <span style={{ fontSize: 16, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}>
          ▾
        </span>
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            right: 0,
            zIndex: 10,
            display: "flex",
            flexDirection: "column",
            minWidth: 81,
            backgroundColor: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            borderRadius: 10,
            boxShadow: "0 8px 20px rgba(0, 0, 0, 0.08)",
            overflow: "hidden",
          }}
        >
          {FILTERS.map((filter) => (
            <button
              key={filter.label}
              type="button"
              onClick={() => {
                onChange(filter.value);
                setOpen(false);
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--color-button-bg)")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              style={{
                padding: "8px 14px",
                fontSize: 13,
                fontWeight: filter.value === status ? 700 : 500,
                color: filter.value === status ? "var(--color-primary)" : "var(--color-text)",
                backgroundColor: "transparent",
                border: "none",
                textAlign: "left",
                cursor: "pointer",
              }}
            >
              {filter.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
