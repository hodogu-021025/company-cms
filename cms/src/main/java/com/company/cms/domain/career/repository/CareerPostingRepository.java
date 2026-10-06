package com.company.cms.domain.career.repository;

import com.company.cms.domain.career.entity.CareerPosting;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface CareerPostingRepository extends JpaRepository<CareerPosting, Long> {

    Optional<CareerPosting> findByPostingGroupAndSlug(String postingGroup, String slug);

    boolean existsByPostingGroupAndSlug(String postingGroup, String slug);

    // 공개 목록: 순서대로 (전체 / 한 직군)
    List<CareerPosting> findAllByOrderBySortOrderAscPkAsc();

    List<CareerPosting> findAllByPostingGroupOrderBySortOrderAscPkAsc(String postingGroup);

    // 공고 관리 목록: 한 페이지씩 (정렬은 Pageable)
    Page<CareerPosting> findAllByPostingGroup(String postingGroup, Pageable pageable);

    Page<CareerPosting> findAllByPostingGroupIn(Collection<String> postingGroups, Pageable pageable);

    // 문제 관리 목록의 공고 제목을 한 번에 붙일 때
    List<CareerPosting> findAllByPostingGroupIn(Collection<String> postingGroups);

    // 새 공고를 맨 뒤에 두기 위한 가장 큰 순서값
    @Query("SELECT COALESCE(MAX(p.sortOrder), 0) FROM CareerPosting p")
    int maxSortOrder();
}
