import type { CareerPosting } from "../data/careerPostings";
import { ApiError, apiJson } from "./client";
import type { PageResponse } from "./types";

// 채용공고 API. 공고는 DB(career_postings)에 있고, 공개 조회는 로그인 없이, 만들기·고치기·지우기는 공고 관리(팀장·관리자)에서 한다

// 공개 조회: group 을 주면 그 직군만. 순서대로
export function fetchPostings(group?: string | null): Promise<CareerPosting[]> {
  return apiJson<CareerPosting[]>(`/careers/postings${group ? `?group=${encodeURIComponent(group)}` : ""}`);
}

// 한 건. 없으면 null
export async function fetchPosting(group: string, id: string): Promise<CareerPosting | null> {
  try {
    return await apiJson<CareerPosting>(`/careers/postings/${encodeURIComponent(group)}/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

// 공고 만들기·고치기. group·id(주소)는 만들 때만 쓰인다 (고칠 때는 바뀌지 않는다). deadline 이 null 이면 상시 채용
export interface CareerPostingInput {
  group: string;
  id: string;
  title: string;
  team: string;
  employmentType: string;
  experience: string;
  location: string;
  postedOn: string;
  deadline: string | null;
  responsibilities: string[];
  requirements: string[];
  preferred: string[];
}

// 공고 관리 목록: group 이 null 이면 범위 안의 전부. 한 페이지씩 (page 는 0부터, 기본 10개)
export function fetchAdminPostings(group: string | null, page = 0, size = 10): Promise<PageResponse<CareerPosting>> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (group) params.set("group", group);
  return apiJson<PageResponse<CareerPosting>>(`/intranet/careers/postings?${params}`);
}

// 범위 안의 공고 전부 (게시 예정 공고 포함). 문항 관리의 공고 선택지에 쓴다 (공개 목록에는 게시 예정 공고가 없다)
export async function fetchAllAdminPostings(): Promise<CareerPosting[]> {
  const all: CareerPosting[] = [];
  for (let page = 0; ; page++) {
    const result = await fetchAdminPostings(null, page, 50);
    all.push(...result.content);
    if (page + 1 >= result.totalPages) return all;
  }
}

export function createPosting(input: CareerPostingInput): Promise<CareerPosting> {
  return apiJson<CareerPosting>("/intranet/careers/postings", { method: "POST", body: JSON.stringify(input) });
}

export function updatePosting(group: string, id: string, input: CareerPostingInput): Promise<CareerPosting> {
  return apiJson<CareerPosting>(`/intranet/careers/postings/${encodeURIComponent(group)}/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) });
}

export function deletePosting(group: string, id: string): Promise<void> {
  return apiJson<void>(`/intranet/careers/postings/${encodeURIComponent(group)}/${encodeURIComponent(id)}`, { method: "DELETE" });
}
