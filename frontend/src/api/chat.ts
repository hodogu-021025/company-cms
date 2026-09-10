import { apiJson } from "./client";

// 관리자 화면용: 같은 질문(정규화 기준)을 묶은 한 줄
export interface UnansweredQuestionSummary {
  normalizedQuestion: string;
  sampleQuestion: string;
  count: number;
  lastAskedAt: string;
}

// 챗봇이 규칙으로 답하지 못한 질문을 서버에 남긴다. 비회원도 보낼 수 있다.
export function reportUnansweredQuestion(question: string): Promise<void> {
  return apiJson<void>("/chat/unanswered", { method: "POST", body: JSON.stringify({ question }) });
}

export function fetchUnansweredQuestions(): Promise<UnansweredQuestionSummary[]> {
  return apiJson<UnansweredQuestionSummary[]>("/admin/chat/unanswered");
}

export function deleteUnansweredQuestion(normalizedQuestion: string): Promise<{ deleted: number }> {
  return apiJson<{ deleted: number }>(`/admin/chat/unanswered?question=${encodeURIComponent(normalizedQuestion)}`, { method: "DELETE" });
}
