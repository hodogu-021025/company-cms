import { describe, expect, it } from "vitest";
import { SLUG_MAX_LENGTH, slugify } from "./slugify";

describe("slugify", () => {
  it("채용 용어는 영어 단어로 바꾸고, 괄호 안 덧붙임은 뺀다", () => {
    expect(slugify("백엔드 개발자 (Spring Boot)")).toBe("backend-developer");
    expect(slugify("프론트엔드 개발자 (React)")).toBe("frontend-developer");
    expect(slugify("데이터 엔지니어 인턴")).toBe("data-engineer-intern");
    expect(slugify("서비스 운영 매니저")).toBe("service-operations-manager");
    expect(slugify("B2B 영업 매니저 (SaaS)")).toBe("b2b-sales-manager");
    expect(slugify("제휴·마케팅 담당자")).toBe("partnership-marketing-specialist");
    expect(slugify("QA 엔지니어")).toBe("qa-engineer");
  });

  it("붙여 쓴 말도 사전에서 가장 긴 말부터 찾는다", () => {
    expect(slugify("고객지원 담당자")).toBe("customer-support-specialist");
    expect(slugify("고객지원팀 매니저")).toBe("customer-support-team-manager");
    expect(slugify("데이터분석가")).toBe("data-analyst");
  });

  it("사전에 없는 한글은 로마자로 적는다", () => {
    expect(slugify("쿠버네티스 엔지니어")).toBe("kubeonetiseu-engineer");
    expect(slugify("  --서비스   기술지원!! ")).toBe("service-gisul-support");
  });

  it("괄호 밖에 글자가 없으면 괄호 안을 쓰고, 글자가 없으면 빈 문자열", () => {
    expect(slugify("(백엔드)")).toBe("backend");
    expect(slugify("()·!")).toBe("");
  });

  it("80자를 넘으면 단어 경계에서 자른다", () => {
    const slug = slugify("데이터 ".repeat(30));
    expect(slug.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
    expect(slug.endsWith("-")).toBe(false);
    expect(slug.startsWith("data-data")).toBe(true);
  });

  it("만든 주소는 서버 규칙(영어 소문자·숫자·하이픈)을 지킨다", () => {
    for (const title of ["프론트엔드 개발자 (React)", "고객지원 담당자", "2027 상반기 신입 개발자", "인공지능 연구원 (계약직)"]) {
      expect(slugify(title)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });
});
