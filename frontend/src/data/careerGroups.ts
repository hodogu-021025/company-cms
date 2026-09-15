// 채용 직군. 채용공고 페이지의 버튼과 직군별 공고 목록(/careers/:group)이 같은 정의를 쓴다.
export interface CareerGroup {
  // 주소에 쓰는 이름 (/careers/develop)
  slug: string;
  // 버튼과 제목에 보이는 이름
  name: string;
  description: string;
}

export const CAREER_GROUPS: CareerGroup[] = [
  { slug: "develop", name: "Develop", description: "제품과 데이터 파이프라인을 만드는 개발 직군입니다." },
  { slug: "operate", name: "Operate", description: "서비스 운영과 고객 지원을 맡는 운영 직군입니다." },
  { slug: "business", name: "Business", description: "영업과 제휴로 고객을 만나는 비즈니스 직군입니다." },
];

export function careerGroupBySlug(slug: string | undefined): CareerGroup | null {
  return CAREER_GROUPS.find((group) => group.slug === slug) ?? null;
}
