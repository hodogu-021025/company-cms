/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CAREER_POSTINGS } from "./careerPostings";

// 서버는 지원 가능 여부·적성검사 기한·"같은 채용 기간에 한 번만"을 공고 사본(cms/.../careers/postings.json)으로 판단한다.
// 공고를 여기서 고치고 서버 사본을 잊으면 지원이 막히거나 기한이 어긋나므로 두 곳이 같은지 확인한다.
// (vitest 는 frontend/ 에서 돈다. Vite 는 frontend 밖 파일을 import 로 못 읽어 파일로 직접 읽는다)
describe("채용공고 서버 사본", () => {
  it("공고 id·직군·제목·게시일·마감일이 서버의 careers/postings.json 과 같다", () => {
    const serverCopy = JSON.parse(readFileSync(resolve(process.cwd(), "../cms/src/main/resources/careers/postings.json"), "utf8")) as unknown;
    const here = CAREER_POSTINGS.map((p) => ({ group: p.group, id: p.id, title: p.title, postedOn: p.postedOn, deadline: p.deadline }));
    expect(serverCopy).toEqual(here);
  });
});
