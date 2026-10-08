import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { isStaffWorkPath } from "../data/navMenus";
import { apiJson } from "../api/client";
import type { InquirySummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import inquiriesIcon from "../image/inquiries_icon.webp";
import { cachedCompletedIds, rememberCompletedIds } from "./inquiryBadgeCache";

// "확인한 답변" 기록은 브라우저(localStorage)에 사용자별로 둔다. 서버에 읽음 상태를 두지 않아도
// "새 답변이 왔다"는 배지를 만들 수 있고, 기록이 없으면(첫 방문·다른 기기) 답변 완료 건이 전부 새 것으로 보인다.
const seenKey = (userId: number) => `seenAnsweredInquiries:${userId}`;

function readSeen(userId: number): Set<number> {
  try {
    const raw = localStorage.getItem(seenKey(userId));
    return new Set(raw ? (JSON.parse(raw) as number[]) : []);
  } catch {
    return new Set();
  }
}

function writeSeen(userId: number, ids: Iterable<number>) {
  try {
    localStorage.setItem(seenKey(userId), JSON.stringify([...ids]));
  } catch {
    // 저장이 막힌 환경(시크릿 모드 등)에서는 배지가 매번 다시 보일 뿐이라 무시해도 된다.
  }
}

const DETAIL_PATH = /^\/inquiries\/(\d+)$/;

// 오른쪽 위 고정 문의 버튼(마이페이지 버튼 위).
//  - 평소: 클릭 → 문의 메인 (/inquiries: 문의하기 버튼 + My 문의 현황).
//  - 로그인 상태에서 아직 확인하지 않은 "답변 완료" 문의가 있으면 빨간 배지에 건수를 띄우고, 클릭 → My 문의 목록.
//  - My 문의 목록을 보거나 해당 문의 상세를 열면 확인한 것으로 기록되어 배지가 사라진다.
export function InquiryFloatingButton() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const [unseen, setUnseen] = useState<number[]>([]);
  const [hover, setHover] = useState(false);
  // 인트라넷에서는 버튼을 그리지 않으므로(아래) 목록도 읽지 않는다
  const hidden = pathname === "/inquiries" || isStaffWorkPath(pathname);

  useEffect(() => {
    // 로그아웃 상태의 잔여 값은 아래 count 계산에서 user 로 걸러지므로 여기서 state 를 비우지 않는다.
    if (loading || !user || hidden) return;
    let cancelled = false;
    const userId = user.userId;
    // 답변 완료 목록은 화면을 옮길 때마다 다시 읽지 않고 기억한 것을 쓴다 (inquiryBadgeCache).
    // 문의 화면(/inquiries/…)에서는 확인 기록을 남겨야 하므로 바로 다시 읽는다
    const cached = pathname.startsWith("/inquiries") ? null : cachedCompletedIds(userId);
    const load =
      cached !== null
        ? Promise.resolve(cached)
        : apiJson<InquirySummary[]>("/inquiries/mine?status=COMPLETED").then((list) => {
            const ids = list.map((inquiry) => inquiry.id);
            rememberCompletedIds(userId, ids);
            return ids;
          });
    load
      .then((completedIds) => {
        if (cancelled) return;
        const seen = readSeen(userId);

        if (pathname === "/inquiries/history") {
          // 목록을 봤으면 지금 있는 답변 완료 건은 전부 확인한 것으로 친다.
          completedIds.forEach((id) => seen.add(id));
        } else {
          const detail = DETAIL_PATH.exec(pathname);
          if (detail) seen.add(Number(detail[1]));
        }
        writeSeen(userId, seen);
        setUnseen(completedIds.filter((id) => !seen.has(id)));
      })
      .catch(() => {
        // 배지는 부가 기능이라 실패해도 버튼은 그대로 "문의하기"로 동작하게 둔다.
      });
    return () => {
      cancelled = true;
    };
  }, [loading, user, pathname, hidden]);

  // 문의 메인 자신에서는 굳이 보여줄 필요가 없다.
  // 문의 메인에서는 중복이라, 인트라넷·관리 화면(직원 업무 화면)에서는 고객용 버튼이라 숨긴다
  if (hidden) return null;

  const count = user ? unseen.length : 0;
  const target = count > 0 ? "/inquiries/history" : "/inquiries";
  const label = count > 0 ? `새 답변 ${count}건 — My 문의 보기` : "문의";

  return (
    <Link
      to={target}
      aria-label={label}
      title={label}
      // 1240px 미만에서는 오른쪽 아래로 옮기고, 휴대폰 폭에서는 작게 줄인다 (index.css .fab-inquiry)
      className="fab-inquiry"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: "fixed",
        top: 84,
        right: 20,
        zIndex: 95,
        width: 60,
        height: 60,
        borderRadius: "50%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        // 배경만 반투명(테마 색에 투명도만 섞음). 커서를 올리면 불투명해지고, 뒤 내용은 살짝 흐려 비친다.
        backgroundColor: hover ? "var(--color-surface)" : "color-mix(in srgb, var(--color-surface) 60%, transparent)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        border: "1px solid var(--color-border)",
        boxShadow: hover ? "0 10px 24px rgba(0, 0, 0, 0.18)" : "0 6px 16px rgba(0, 0, 0, 0.12)",
        transform: hover ? "scale(1.08)" : "scale(1)",
        transition: "transform 0.2s, box-shadow 0.2s, background-color 0.2s",
      }}
    >
      <img src={inquiriesIcon} alt="" width={50} height={50} style={{ display: "block" }} draggable={false} />
      {count > 0 && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: -4,
            right: -4,
            minWidth: 20,
            height: 20,
            padding: "0 6px",
            boxSizing: "border-box",
            borderRadius: 999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 11,
            fontWeight: 700,
            lineHeight: 1,
            color: "#ffffff",
            backgroundColor: "var(--color-danger)",
            border: "2px solid var(--color-surface)",
          }}
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
