import type { AttachmentResponse } from "../api/types";

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif"];

// 사진 첨부인지: 서버가 준 contentType 이 image/ 로 시작하거나, 그게 없으면 확장자로 본다
export function isImageAttachment(attachment: AttachmentResponse): boolean {
  if (attachment.contentType?.toLowerCase().startsWith("image/")) return true;
  const ext = attachment.originalFilename.split(".").pop()?.toLowerCase() ?? "";
  return IMAGE_EXTENSIONS.includes(ext);
}
