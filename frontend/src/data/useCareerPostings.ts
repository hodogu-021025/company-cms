import { useEffect, useState } from "react";
import { fetchPosting, fetchPostings } from "../api/careerPostings";
import type { CareerPosting } from "./careerPostings";

// 공고 목록. group 이 undefined 면 읽지 않고(없는 직군), null 이면 전 직군.
// postings 가 null 이면 읽는 중, error 면 못 읽음
export function useCareerPostings(group: string | null | undefined): { postings: CareerPosting[] | null; error: boolean } {
  const [state, setState] = useState<{ key: string; postings: CareerPosting[] | null; error: boolean }>({ key: "", postings: null, error: false });
  const key = group === undefined ? "" : (group ?? "*");

  useEffect(() => {
    if (group === undefined) return;
    let cancelled = false;
    fetchPostings(group)
      .then((postings) => !cancelled && setState({ key, postings, error: false }))
      .catch(() => !cancelled && setState({ key, postings: null, error: true }));
    return () => {
      cancelled = true;
    };
  }, [group, key]);

  // 직군을 바꾸면 새 목록이 올 때까지 읽는 중으로 본다
  return state.key === key ? { postings: state.postings, error: state.error } : { postings: null, error: false };
}

// 공고 한 건. posting 이 undefined 면 읽는 중, null 이면 없는 공고. retry 로 다시 읽는다 (못 읽었을 때)
export function useCareerPosting(group: string | undefined, id: string | undefined): { posting: CareerPosting | null | undefined; error: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const key = `${group ?? ""}/${id ?? ""}#${attempt}`;
  const [state, setState] = useState<{ key: string; posting: CareerPosting | null | undefined; error: boolean }>({ key: "", posting: undefined, error: false });
  const retry = () => setAttempt((n) => n + 1);

  useEffect(() => {
    if (!group || !id) return;
    let cancelled = false;
    fetchPosting(group, id)
      .then((posting) => !cancelled && setState({ key, posting, error: false }))
      .catch(() => !cancelled && setState({ key, posting: undefined, error: true }));
    return () => {
      cancelled = true;
    };
  }, [group, id, key]);

  if (!group || !id) return { posting: null, error: false, retry };
  return state.key === key ? { posting: state.posting, error: state.error, retry } : { posting: undefined, error: false, retry };
}
