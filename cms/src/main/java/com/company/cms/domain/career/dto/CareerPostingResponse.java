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
        int sortOrder
) {
    public static CareerPostingResponse from(CareerPosting p) {
        return new CareerPostingResponse(p.getSlug(), p.getPostingGroup(), p.getTitle(), p.getTeam(), p.getEmploymentType(), p.getExperience(),
                p.getLocation(), p.getPostedOn(), p.getDeadline(), p.responsibilityList(), p.requirementList(), p.preferredList(), p.getSortOrder());
    }
}
