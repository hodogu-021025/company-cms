// 채팅 메시지 같은 일반 글에서 URL 을 찾아 글 조각과 링크 조각으로 나눈다.
// 화면에서는 링크 조각을 <a>(외부) 또는 라우터 <Link>(우리 사이트 안 주소)로 그린다.

export type TextPart = { type: "text"; value: string };
export type LinkPart = {
  type: "link";
  // 화면에 보이는 글자 (붙여 넣은 그대로)
  label: string;
  // 실제로 여는 주소. www. 로만 시작한 글에는 https:// 를 붙인다
  href: string;
  // 우리 사이트 안 주소면 라우터 경로(/board/12 등), 아니면 null
  internalPath: string | null;
};
export type LinkifiedPart = TextPart | LinkPart;

// http(s):// 또는 www. 로 시작해서 공백·따옴표·꺾쇠·한글이 나오기 전까지.
// "https://…/12입니다" 처럼 한국어 문장이 바로 이어지는 일이 흔해서 한글에서 끊는다.
const URL_PATTERN = /(?:https?:\/\/|www\.)[^\s<>"'ᄀ-ᇿ㄰-㆏가-힯]+/gi;
// 문장 끝 문장부호는 링크에 넣지 않는다 ("주소는 https://a.com." → "https://a.com")
const TRAILING_PUNCTUATION = /[.,;:!?'"]+$/;
const SCHEME_OR_WWW = /^(?:https?:\/\/|www\.)/i;

function count(text: string, ch: string): number {
  return text.split(ch).length - 1;
}

// 뒤에 붙은 문장부호와 짝이 없는 닫는 괄호를 떼어 낸다. (위키 주소처럼 괄호가 짝을 이루면 그대로 둔다)
function trimUrlEnd(raw: string): string {
  let url = raw.replace(TRAILING_PUNCTUATION, "");
  while (url.endsWith(")") && count(url, "(") < count(url, ")")) {
    url = url.slice(0, -1).replace(TRAILING_PUNCTUATION, "");
  }
  return url;
}

// 우리 사이트(현재 origin) 주소면 라우터로 이동할 경로를, 아니면 null 을 돌려준다
function internalPathOf(href: string, origin: string): string | null {
  try {
    const url = new URL(href);
    if (url.origin !== origin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function linkify(text: string, origin: string = typeof window === "undefined" ? "" : window.location.origin): LinkifiedPart[] {
  const parts: LinkifiedPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const label = trimUrlEnd(match[0]);
    // 문장부호를 떼고 나서 "https://" 나 "www." 만 남으면 링크가 아니다
    if (label.replace(SCHEME_OR_WWW, "") === "") continue;
    const start = match.index;
    if (start > cursor) parts.push({ type: "text", value: text.slice(cursor, start) });
    const href = /^https?:\/\//i.test(label) ? label : `https://${label}`;
    parts.push({ type: "link", label, href, internalPath: internalPathOf(href, origin) });
    cursor = start + label.length;
  }
  if (cursor < text.length) parts.push({ type: "text", value: text.slice(cursor) });
  return parts;
}
