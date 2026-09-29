import { apiJson } from "./client";
import type { PageResponse } from "./types";

// 관리자 화면용: 같은 질문(정규화 기준)을 묶은 한 줄
export interface UnansweredQuestionSummary {
  normalizedQuestion: string;
  sampleQuestion: string;
  count: number;
  lastAskedAt: string;
}

// 관리자가 화면에서 등록한 답변 규칙
export interface ChatFaqRule {
  id: number;
  keywords: string[];
  answer: string;
  linkLabel: string | null;
  linkTo: string | null;
  active: boolean;
  updatedAt: string;
}

export interface ChatFaqRuleInput {
  keywords: string[];
  answer: string;
  linkLabel?: string;
  linkTo?: string;
  active?: boolean;
  // 이 규칙으로 답하게 된 미응답 질문 묶음(정규화된 질문). 저장과 함께 목록에서 지워진다.
  resolveQuestion?: string;
}

// 챗봇이 규칙으로 답하지 못한 질문을 서버에 남긴다. 비회원도 보낼 수 있다.
export function reportUnansweredQuestion(question: string): Promise<void> {
  return apiJson<void>("/chat/unanswered", { method: "POST", body: JSON.stringify({ question }) });
}

// 챗봇이 시작할 때 읽는 활성 규칙(공개)
export function fetchChatRules(): Promise<ChatFaqRule[]> {
  return apiJson<ChatFaqRule[]>("/chat/rules");
}

// 관리자 목록은 10개씩 (자주 들어온 순)
export function fetchUnansweredQuestions(page = 0, size = 10): Promise<PageResponse<UnansweredQuestionSummary>> {
  return apiJson<PageResponse<UnansweredQuestionSummary>>(`/admin/chat/unanswered?page=${page}&size=${size}`);
}

export function deleteUnansweredQuestion(normalizedQuestion: string): Promise<{ deleted: number }> {
  return apiJson<{ deleted: number }>(`/admin/chat/unanswered?question=${encodeURIComponent(normalizedQuestion)}`, { method: "DELETE" });
}

// 관리자 규칙 목록은 10개씩 (최근 수정 순)
export function fetchAdminChatRules(page = 0, size = 10): Promise<PageResponse<ChatFaqRule>> {
  return apiJson<PageResponse<ChatFaqRule>>(`/admin/chat/rules?page=${page}&size=${size}`);
}

export function createChatRule(input: ChatFaqRuleInput): Promise<ChatFaqRule> {
  return apiJson<ChatFaqRule>("/admin/chat/rules", { method: "POST", body: JSON.stringify(input) });
}

export function updateChatRule(id: number, input: ChatFaqRuleInput): Promise<ChatFaqRule> {
  return apiJson<ChatFaqRule>(`/admin/chat/rules/${id}`, { method: "PUT", body: JSON.stringify(input) });
}

export function deleteChatRule(id: number): Promise<void> {
  return apiJson<void>(`/admin/chat/rules/${id}`, { method: "DELETE" });
}
