import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { isStaffWorkPath } from "../data/navMenus";
import { fetchChatRules, reportUnansweredQuestion } from "../api/chat";
import { useAuth } from "../auth/AuthContext";
import aiIcon from "../image/mypage_icon.webp";
// 답변 지식(규칙·문구)은 패널을 처음 열 때 내려받는다 (loadKnowledge). 여기서는 타입만 쓴다
import type { BotReply, Topic } from "./aiChatKnowledge";
import { LogoLoader } from "./LogoLoader";

type Knowledge = typeof import("./aiChatKnowledge");

interface Message {
  id: number;
  role: "user" | "bot";
  text: string;
  links?: BotReply["links"];
  suggestions?: string[];
}

let nextId = 1;
function makeMessage(role: Message["role"], reply: BotReply | string): Message {
  const body = typeof reply === "string" ? { text: reply } : reply;
  return { id: nextId++, role, ...body };
}

const bubbleBase: CSSProperties = {
  maxWidth: "84%",
  padding: "10px 14px",
  borderRadius: 14,
  fontSize: 13.5,
  lineHeight: 1.55,
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
};

// STAR AI 데모 채팅. 오른쪽 위 플로팅 버튼 묶음의 두 번째 칸(문의 버튼 아래, top: 152)에 별 아이콘 버튼이 있고,
// 누르면 그 아래로 패널이 열려 사이트 안내 질문에 규칙 기반으로 답한다.
// 대화 내용은 패널을 닫아도 유지된다(컴포넌트가 계속 마운트되어 있고 패널만 숨긴다).
export function AiChatWidget() {
  const [open, setOpen] = useState(false);
  // 닫을 때 바로 언마운트하지 않고 닫힘 애니메이션이 끝날 때까지 패널을 남겨 둔다.
  const [closing, setClosing] = useState(false);
  // 인사말은 지식 모듈이 오면 넣는다 (그동안은 로딩 표시)
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [hover, setHover] = useState(false);
  const { user } = useAuth();
  const { pathname } = useLocation();
  // 직전 답변의 주제. "그건 얼마야?"처럼 주어가 빠진 후속 질문을 같은 주제로 이어 주기 위해 기억한다.
  const previousTopicRef = useRef<Topic | null>(null);
  // 관리자 등록 규칙은 패널을 처음 열 때 한 번만 받는다 (채팅을 안 여는 방문자에게는 요청을 보내지 않는다)
  const rulesRequestedRef = useRef(false);
  const knowledgeRef = useRef<Knowledge | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  // 새 메시지가 오면 맨 아래로, 패널을 열면 입력창에 포커스
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, thinking, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closePanel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // closePanel 은 렌더마다 새로 만들어지지만 open 이 바뀔 때만 다시 등록하면 충분하다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // 닫힘 애니메이션 종료 처리. animationend 가 오지 않는 경우(백그라운드 탭 등)를 대비해 타임아웃으로도 마무리한다.
  function finishClosing() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setClosing(false);
  }

  // 답변 지식 모듈. 한 번 받으면 기억해 둔다
  function loadKnowledge(): Promise<Knowledge> {
    if (knowledgeRef.current) return Promise.resolve(knowledgeRef.current);
    return import("./aiChatKnowledge").then((knowledge) => (knowledgeRef.current = knowledge));
  }

  function openPanel() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setClosing(false);
    setOpen(true);
    if (!rulesRequestedRef.current) {
      rulesRequestedRef.current = true;
      // 지식이 오면 먼저 인사말을 띄우고, 관리자 규칙은 받는 대로 얹는다
      const loading = loadKnowledge().then((knowledge) => {
        setMessages((prev) => (prev.length === 0 ? [makeMessage("bot", knowledge.OPENING_REPLY)] : prev));
        return knowledge;
      });
      Promise.all([loading, fetchChatRules()])
        .then(([knowledge, rules]) => knowledge.setCustomRules(rules))
        .catch(() => {
          // 규칙을 못 받아도 코드에 든 기본 규칙으로 계속 답한다
        });
    }
  }

  function closePanel() {
    if (!open) return;
    setOpen(false);
    setClosing(true);
    closeTimerRef.current = window.setTimeout(finishClosing, 300); // CSS 애니메이션(0.18s)보다 넉넉하게
  }

  async function ask(question: string) {
    const trimmed = question.trim();
    if (!trimmed || thinking) return;
    setMessages((prev) => [...prev, makeMessage("user", trimmed)]);
    setInput("");
    setThinking(true);
    try {
      const reply = await (await loadKnowledge()).answerQuestion(trimmed, { user, previousTopic: previousTopicRef.current });
      if (reply.topic) previousTopicRef.current = reply.topic;
      if (reply.unanswered) {
        // 답하지 못한 질문은 관리자가 규칙을 보강할 수 있도록 서버에 남긴다. 실패해도 대화는 그대로 이어간다.
        reportUnansweredQuestion(trimmed).catch(() => {});
      }
      setMessages((prev) => [...prev, makeMessage("bot", reply)]);
    } finally {
      setThinking(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(input);
  }

  const last = messages.at(-1);
  const suggestions = !thinking && last?.role === "bot" ? (last.suggestions ?? []) : [];

  // 인트라넷(직원 업무 화면)에서는 고객용 데모 챗봇을 띄우지 않는다. 훅은 위에서 모두 호출된 뒤라 조건부 반환이 안전하다.
  if (isStaffWorkPath(pathname)) return null;

  return (
    <>
      {(open || closing) && (
        <div
          role="dialog"
          aria-label="STAR ChatBot 채팅"
          className={`ai-chat-panel${closing ? " ai-chat-panel--closing" : ""}`}
          // 닫힘 애니메이션이 끝나면 그제야 DOM 에서 뺀다 (reduced-motion 에서도 아주 짧은 애니메이션이 끝나며 발생).
          onAnimationEnd={(e) => {
            // 자식(메시지) 애니메이션의 버블링 이벤트는 무시하고 패널 자신의 닫힘 애니메이션만 본다.
            if (closing && e.target === e.currentTarget) finishClosing();
          }}
          style={{
            position: "fixed",
            right: 20,
            top: 220, // 버튼(top 152, 높이 60) 아래 8px
            zIndex: 96,
            width: "min(360px, calc(100vw - 32px))",
            height: "min(560px, calc(100vh - 244px))",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            borderRadius: 18,
            backgroundColor: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            boxShadow: "0 24px 56px rgba(0, 0, 0, 0.22)",
          }}
        >
          {/* 헤더 */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "12px 14px",
              borderBottom: "1px solid var(--color-border)",
              background: "linear-gradient(135deg, rgba(37, 99, 235, 0.12), rgba(139, 92, 246, 0.12))",
            }}
          >
            <img src={aiIcon} alt="" width={30} height={30} style={{ display: "block" }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>STAR ChatBot (Demo)</div>
              <div style={{ fontSize: 11, color: "var(--color-text-muted)" }}>
                <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", backgroundColor: "#22c55e", marginRight: 5 }} />
                온라인
              </div>
            </div>
            <button
              type="button"
              onClick={closePanel}
              aria-label="채팅 닫기"
              style={{ border: "none", background: "transparent", color: "var(--color-text-muted)", fontSize: 18, cursor: "pointer", padding: 4, lineHeight: 1 }}
            >
              ✕
            </button>
          </div>

          {/* 메시지 목록 */}
          <div ref={listRef} style={{ flex: 1, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            {messages.length === 0 && <LogoLoader size={20} label="채팅 준비 중" style={{ padding: "6px 0" }} />}
            {messages.map((message) => (
              <div key={message.id} className="ai-chat-message" style={{ display: "flex", flexDirection: "column", alignItems: message.role === "user" ? "flex-end" : "flex-start", gap: 6 }}>
                <div
                  style={{
                    ...bubbleBase,
                    color: message.role === "user" ? "var(--color-primary-text)" : "var(--color-text)",
                    backgroundColor: message.role === "user" ? "var(--color-primary)" : "var(--color-button-bg)",
                    borderBottomRightRadius: message.role === "user" ? 4 : 14,
                    borderBottomLeftRadius: message.role === "user" ? 14 : 4,
                  }}
                >
                  {message.text}
                </div>
                {message.links && message.links.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {message.links.map((link) => (
                      <Link
                        key={link.to + link.label}
                        to={link.to}
                        onClick={closePanel}
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          padding: "5px 10px",
                          borderRadius: 999,
                          textDecoration: "none",
                          color: "var(--color-primary)",
                          border: "1px solid var(--color-primary)",
                          backgroundColor: "transparent",
                        }}
                      >
                        {link.label} →
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {thinking && (
              <div className="ai-chat-message" style={{ display: "flex" }}>
                <div style={{ ...bubbleBase, backgroundColor: "var(--color-button-bg)", display: "flex", gap: 4, alignItems: "center", padding: "12px 14px" }} aria-label="답변 작성 중">
                  <span className="ai-chat-dot" />
                  <span className="ai-chat-dot" />
                  <span className="ai-chat-dot" />
                </div>
              </div>
            )}
          </div>

          {/* 후속 질문 칩 */}
          {suggestions.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "0 14px 10px" }}>
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void ask(suggestion)}
                  style={{
                    fontSize: 12,
                    padding: "6px 10px",
                    borderRadius: 999,
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-surface)",
                    color: "var(--color-text)",
                    cursor: "pointer",
                  }}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          {/* 입력 */}
          <form onSubmit={onSubmit} style={{ display: "flex", gap: 8, padding: "10px 12px", borderTop: "1px solid var(--color-border)" }}>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="궁금한 걸 물어보세요"
              aria-label="질문 입력"
              maxLength={300}
              style={{
                flex: 1,
                minWidth: 0,
                padding: "10px 12px",
                fontSize: 13.5,
                borderRadius: 10,
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg)",
                color: "var(--color-text)",
                outline: "none",
              }}
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              style={{
                padding: "0 14px",
                fontSize: 13,
                fontWeight: 700,
                borderRadius: 10,
                border: "none",
                backgroundColor: "var(--color-primary)",
                color: "var(--color-primary-text)",
                cursor: !input.trim() || thinking ? "default" : "pointer",
                opacity: !input.trim() || thinking ? 0.5 : 1,
              }}
            >
              보내기
            </button>
          </form>
        </div>
      )}

      {/* 열기/닫기 버튼: 오른쪽 위, 문의 버튼 바로 아래 */}
      <button
        type="button"
        onClick={() => (open ? closePanel() : openPanel())}
        aria-label={open ? "STAR ChatBot 채팅 닫기" : "STAR ChatBot에게 물어보기"}
        title={open ? "닫기" : "STAR ChatBot에게 물어보기"}
        aria-expanded={open}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          position: "fixed",
          right: 20,
          top: 152,
          zIndex: 96,
          width: 60,
          height: 60,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 0,
          cursor: "pointer",
          backgroundColor: hover || open ? "var(--color-surface)" : "color-mix(in srgb, var(--color-surface) 60%, transparent)",
          backdropFilter: "blur(6px)",
          WebkitBackdropFilter: "blur(6px)",
          border: "1px solid var(--color-border)",
          boxShadow: hover ? "0 10px 24px rgba(0, 0, 0, 0.18)" : "0 6px 16px rgba(0, 0, 0, 0.12)",
          transform: hover ? "scale(1.08)" : "scale(1)",
          transition: "transform 0.2s, box-shadow 0.2s, background-color 0.2s",
        }}
      >
        {open ? (
          <span style={{ fontSize: 22, color: "var(--color-text)", lineHeight: 1 }}>✕</span>
        ) : (
          <img src={aiIcon} alt="" width={50} height={50} style={{ display: "block" }} draggable={false} />
        )}
      </button>
    </>
  );
}
