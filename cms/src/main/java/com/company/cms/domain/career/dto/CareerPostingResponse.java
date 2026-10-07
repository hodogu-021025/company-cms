package com.company.cms.domain.career.dto;

import com.company.cms.domain.career.entity.CareerPosting;

import java.time.LocalDate;
import java.util.List;

// 공고 한 건. 모양은 프론트의 CareerPosting 타입과 같다 (id 는 주소에 쓰는 slug)
public record CareerPostingResponse(
        String id,
        String group,
        String title,
        String team,
        String employmentType,
        String experience,
        String location,
        LocalDate postedOn,
        LocalDate deadline,
        List<String> responsibilities,
        List<String> requirements,
        List<String> preferred,
        int sortOrder,
        // 공고 관리 목록에서만: 이 공고 지원자가 받을 활성 문항 수 (0 이면 지원할 수 없다). 공개 조회에서는 null
        Integer questionCount,
        // 공고 관리 목록에서만: 지금 채용 기간(게시일)에 지원서가 들어왔는지 (그러면 게시일을 바꿀 수 없다). 공개 조회에서는 null
        Boolean hasApplications
) {
    public static CareerPostingResponse from(CareerPosting p) {
        return from(p, null, null);
    }

    public static CareerPostingResponse from(CareerPosting p, Integer questionCount, Boolean hasApplications) {
        return new CareerPostingResponse(p.getSlug(), p.getPostingGroup(), p.getTitle(), p.getTeam(), p.getEmploymentType(), p.getExperience(),
                p.getLocation(), p.getPostedOn(), p.getDeadline(), p.responsibilityList(), p.requirementList(), p.preferredList(), p.getSortOrder(),
                questionCount, hasApplications);
    }
}
