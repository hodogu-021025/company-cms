import { useRef, useState, type DragEvent } from "react";
import { formatBytes } from "../lib/format";
import { labelStyle } from "../styles/shared";

// 문의·공지·게시글 작성 화면이 함께 쓰는 첨부 파일 양식.
// 눌러서 고르거나 끌어다 놓는 상자 + 파일 목록(삭제 버튼). 20MB 를 넘는 파일은 받지 않는다.
export const MAX_ATTACHMENT_SIZE = 20 * 1024 * 1024;

export interface AttachmentItem {
  key: string | number;
  name: string;
  size: number;
}

export function AttachmentDropzone({
  items,
  onAdd,
  onRemove,
  onError,
  disabled = false,
  label = "첨부 파일",
  hint = "첨부할 파일을 업로드하거나 마우스로 끌어다 놓으세요. (20MB 이하의 문서 및 이미지 등록 가능)",
  emptyText,
}: {
  items: AttachmentItem[];
  // 크기 검사를 통과한 파일만 넘어온다 (input 의 살아있는 FileList 가 아니라 배열 스냅샷)
  onAdd: (files: File[]) => void;
  onRemove: (item: AttachmentItem) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
  label?: string;
  hint?: string;
  // 목록이 비었을 때 상자 아래에 보일 글 (없으면 아무것도 안 보인다)
  emptyText?: string;
}) {
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function addFiles(incoming: FileList | null) {
    if (disabled || !incoming || incoming.length === 0) return;
    // incoming(=input.files)은 input 이 살아있는 참조라, input.value 를 비우면 같이 비어버린다. 먼저 배열로 복사한다.
    const snapshot = Array.from(incoming);
    if (snapshot.some((file) => file.size > MAX_ATTACHMENT_SIZE)) {
      onError?.("20MB를 초과하는 파일은 첨부할 수 없습니다.");
      return;
    }
    onAdd(snapshot);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    addFiles(e.dataTransfer.files);
  }

  return (
    <div style={{ marginBottom: 24 }}>
      <label style={labelStyle}>{label}</label>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        aria-label={`${label} 선택`}
        onClick={() => !disabled && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "14px 16px",
          border: `1px solid ${dragOver ? "var(--color-primary)" : "var(--color-border)"}`,
          borderRadius: 10,
          backgroundColor: dragOver ? "var(--color-button-bg)" : "var(--color-bg)",
          cursor: disabled ? "default" : "pointer",
          opacity: disabled ? 0.6 : 1,
          transition: "border-color 0.2s, background-color 0.2s",
        }}
      >
        <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>{hint}</span>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        aria-label={`${label} 파일`}
        disabled={disabled}
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
        style={{ display: "none" }}
      />

      {items.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
          {items.map((item) => (
            <li
              key={item.key}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                padding: "8px 12px",
                fontSize: 13,
                color: "var(--color-text)",
                border: "1px solid var(--color-border)",
                borderRadius: 8,
                marginBottom: 6,
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {item.name} ({formatBytes(item.size)})
              </span>
              <button
                type="button"
                onClick={() => onRemove(item)}
                disabled={disabled}
                aria-label={`${item.name} 삭제`}
                style={{ flexShrink: 0, background: "none", border: "none", color: "var(--color-danger)", cursor: disabled ? "default" : "pointer", fontSize: 13 }}
              >
                삭제
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length === 0 && emptyText && <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--color-text-muted)" }}>{emptyText}</p>}
    </div>
  );
}
