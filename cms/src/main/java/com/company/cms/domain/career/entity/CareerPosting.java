package com.company.cms.domain.career.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

// 채용공고 (V44). (postingGroup, slug) 가 공고의 주소이자 지원서·적성검사 문항이 가리키는 키라 만든 뒤에는 바꾸지 않는다.
// 주요 업무·자격 요건·우대 사항은 줄바꿈으로 나눠 한 칸에 둔다. deadline 이 null 이면 상시 채용
@Entity
@Table(name = "career_postings")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CareerPosting extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "posting_pk")
    private Long pk;

    @Column(name = "posting_group", length = 20, nullable = false)
    private String postingGroup;

    @Column(name = "slug", length = 80, nullable = false)
    private String slug;

    @Column(name = "title", length = 150, nullable = false)
    private String title;

    @Column(name = "team", length = 50, nullable = false)
    private String team;

    @Column(name = "employment_type", length = 10, nullable = false)
    private String employmentType;

    @Column(name = "experience", length = 100, nullable = false)
    private String experience;

    @Column(name = "location", length = 100, nullable = false)
    private String location;

    @Column(name = "posted_on", nullable = false)
    private LocalDate postedOn;

    @Column(name = "deadline")
    private LocalDate deadline;

    @Column(name = "responsibilities", columnDefinition = "TEXT", nullable = false)
    private String responsibilities;

    @Column(name = "requirements", columnDefinition = "TEXT", nullable = false)
    private String requirements;

    @Column(name = "preferred", columnDefinition = "TEXT", nullable = false)
    private String preferred;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    public CareerPosting(String postingGroup, String slug, Content content, int sortOrder) {
        this.postingGroup = postingGroup;
        this.slug = slug;
        this.sortOrder = sortOrder;
        apply(content);
    }

    // 주소(직군·slug)를 뺀 나머지를 바꾼다
    public void update(Content content, int sortOrder) {
        this.sortOrder = sortOrder;
        apply(content);
    }

    private void apply(Content c) {
        this.title = c.title();
        this.team = c.team();
        this.employmentType = c.employmentType();
        this.experience = c.experience();
        this.location = c.location();
        this.postedOn = c.postedOn();
        this.deadline = c.deadline();
        this.responsibilities = String.join("\n", c.responsibilities());
        this.requirements = String.join("\n", c.requirements());
        this.preferred = String.join("\n", c.preferred());
    }

    public List<String> responsibilityList() {
        return lines(responsibilities);
    }

    public List<String> requirementList() {
        return lines(requirements);
    }

    public List<String> preferredList() {
        return lines(preferred);
    }

    private static List<String> lines(String joined) {
        return joined == null || joined.isBlank() ? List.of() : Arrays.asList(joined.split("\n"));
    }

    // 공고 본문 (주소 제외). 서비스가 검증·정리한 값을 넘긴다
    public record Content(String title, String team, String employmentType, String experience, String location,
                          LocalDate postedOn, LocalDate deadline, List<String> responsibilities, List<String> requirements, List<String> preferred) {
    }
}
