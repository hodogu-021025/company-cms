import { describe, expect, it } from "vitest";
import { linkify } from "./linkify";

const origin = "https://hdg3383.com";

describe("linkify", () => {
  it("URL 이 없으면 글 하나로 돌려준다", () => {
    expect(linkify("회의 10시", origin)).toEqual([{ type: "text", value: "회의 10시" }]);
    expect(linkify("", origin)).toEqual([]);
  });

  it("http(s) 주소를 링크 조각으로 나눈다", () => {
    expect(linkify("자료는 https://example.com/docs?x=1 참고", origin)).toEqual([
      { type: "text", value: "자료는 " },
      { type: "link", label: "https://example.com/docs?x=1", href: "https://example.com/docs?x=1", internalPath: null },
      { type: "text", value: " 참고" },
    ]);
  });

  it("www. 로 시작하면 https:// 를 붙여서 연다", () => {
    expect(linkify("www.example.com 봐줘", origin)[0]).toEqual({ type: "link", label: "www.example.com", href: "https://www.example.com", internalPath: null });
  });

  it("우리 사이트 주소는 라우터 경로로 바꾼다", () => {
    expect(linkify("공지 https://hdg3383.com/board/12#top 확인", origin)[1]).toEqual({
      type: "link",
      label: "https://hdg3383.com/board/12#top",
      href: "https://hdg3383.com/board/12#top",
      internalPath: "/board/12#top",
    });
    // origin 이 다르면(포트·프로토콜 포함) 바깥 주소다
    expect(linkify("http://hdg3383.com/board/12", origin)[0]).toMatchObject({ internalPath: null });
  });

  it("한국어 문장이 바로 이어지면 한글 앞에서 끊는다", () => {
    expect(linkify("https://example.com/a입니다", origin)).toEqual([
      { type: "link", label: "https://example.com/a", href: "https://example.com/a", internalPath: null },
      { type: "text", value: "입니다" },
    ]);
  });

  it("문장 끝 문장부호와 짝 없는 괄호는 링크에 넣지 않는다", () => {
    expect(linkify("(https://example.com/a).", origin)).toEqual([
      { type: "text", value: "(" },
      { type: "link", label: "https://example.com/a", href: "https://example.com/a", internalPath: null },
      { type: "text", value: ")." },
    ]);
    // 괄호가 짝을 이루는 주소는 그대로 둔다
    expect(linkify("https://ko.wikipedia.org/wiki/A_(B)", origin)[0]).toMatchObject({ label: "https://ko.wikipedia.org/wiki/A_(B)" });
  });

  it("주소가 여러 개면 모두 나눈다", () => {
    const parts = linkify("https://a.com 그리고 https://b.com", origin);
    expect(parts.map((p) => p.type)).toEqual(["link", "text", "link"]);
  });

  it("https:// 만 있으면 링크가 아니다", () => {
    expect(linkify("https:// 뒤에 아무것도 없음", origin)).toEqual([{ type: "text", value: "https:// 뒤에 아무것도 없음" }]);
  });
});
