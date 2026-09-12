import { Fragment, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { linkify } from "../lib/linkify";

const baseLinkStyle: CSSProperties = { color: "inherit", textDecoration: "underline", textUnderlineOffset: 2, wordBreak: "break-all" };

// 글 안의 URL 을 누를 수 있는 링크로 그린다. 우리 사이트 주소(공지 등)는 앱 안에서 이동하고,
// 바깥 주소는 새 탭으로 연다. 글자색은 감싼 글(말풍선)을 따르고, linkStyle 로 바꿀 수 있다(본문에서는 강조색).
export function LinkifiedText({ text, linkStyle: override }: { text: string; linkStyle?: CSSProperties }) {
  const linkStyle = override ? { ...baseLinkStyle, ...override } : baseLinkStyle;
  return (
    <>
      {linkify(text).map((part, index) => {
        if (part.type === "text") return <Fragment key={index}>{part.value}</Fragment>;
        if (part.internalPath !== null) {
          return (
            <Link key={index} to={part.internalPath} style={linkStyle}>
              {part.label}
            </Link>
          );
        }
        return (
          <a key={index} href={part.href} target="_blank" rel="noopener noreferrer" style={linkStyle}>
            {part.label}
          </a>
        );
      })}
    </>
  );
}
