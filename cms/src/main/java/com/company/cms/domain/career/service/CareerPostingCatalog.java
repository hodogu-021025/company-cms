package com.company.cms.domain.career.service;

import com.company.cms.domain.career.repository.CareerPostingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Optional;

// 지원 가능 여부·적성검사 기한·"같은 채용 기간에 한 번만"을 판단할 때 쓰는 공고의 요점 (직군·id·제목·모집 기간).
// 공고는 DB(career_postings, V44)에 있고 공고 관리에서 바뀐다. 예전에는 careers/postings.json 사본이었다
@Component
@RequiredArgsConstructor
public class CareerPostingCatalog {

    private final CareerPostingRepository repository;

    // 공고 한 건. deadline 이 null 이면 상시 채용
    public record Posting(String group, String id, String title, LocalDate postedOn, LocalDate deadline) {
        public boolean closedOn(LocalDate today) {
            return deadline != null && deadline.isBefore(today);
        }

        // 게시일 전 (예약해 둔 공고). 공개 목록에 보이지 않고 지원도 받지 않는다
        public boolean notYetPostedOn(LocalDate today) {
            return postedOn != null && postedOn.isAfter(today);
        }
    }

    @Transactional(readOnly = true)
    public Optional<Posting> find(String group, String id) {
        return repository.findByPostingGroupAndSlug(group, id)
                .map(p -> new Posting(p.getPostingGroup(), p.getSlug(), p.getTitle(), p.getPostedOn(), p.getDeadline()));
    }
}
