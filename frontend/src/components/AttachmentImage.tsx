import { useEffect, useState } from "react";
import { fetchBlob } from "../api/client";
import type { AttachmentResponse } from "../api/types";

// 글 상세에 사진 첨부를 바로 보여준다. 첨부 다운로드는 인증 헤더가 필요해 <img src> 로 바로 못 가져오므로
// 인증을 붙여 받아 온 뒤 object URL 로 그린다. 화면을 떠나면 URL 을 해제한다.
export function AttachmentImage({ attachment }: { attachment: AttachmentResponse }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    fetchBlob(attachment.downloadUrl)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.downloadUrl]);

  if (failed) {
    return <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-muted)" }}>사진을 불러오지 못했습니다: {attachment.originalFilename}</p>;
  }
  return (
    <figure style={{ margin: 0 }}>
      {src === null ? (
        <div aria-label={`${attachment.originalFilename} 불러오는 중`} style={{ height: 160, borderRadius: 10, backgroundColor: "var(--color-button-bg)" }} />
      ) : (
        <img src={src} alt={attachment.originalFilename} style={{ display: "block", maxWidth: "100%", height: "auto", borderRadius: 10, border: "1px solid var(--color-border)" }} />
      )}
      <figcaption style={{ marginTop: 6, fontSize: 12, color: "var(--color-text-muted)" }}>{attachment.originalFilename}</figcaption>
    </figure>
  );
}
