package com.company.cms.domain.career.service;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.domain.career.dto.CareerPostingRequest;
import com.company.cms.domain.career.dto.CareerPostingResponse;
import com.company.cms.domain.career.entity.CareerPosting;
import com.company.cms.domain.career.repository.AptitudeQuestionRepository;
import com.company.cms.domain.career.repository.CareerPostingRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

// 채용공고: 공개 페이지의 조회와 공고 관리의 만들기·고치기·지우기.
// 공고 관리는 팀장이 자기 부서 직군의 공고만, 관리자는 전부 다룬다 (범위는 CareerApplicationService.scopeFor)
@Service
@RequiredArgsConstructor
public class CareerPostingService {

    public static final String OUT_OF_SCOPE_MESSAGE = "우리 팀 직군의 공고만 다룰 수 있습니다.";
    public static final String DUPLICATE_MESSAGE = "그 직군에 같은 주소의 공고가 이미 있습니다.";
    static final Set<String> EMPLOYMENT_TYPES = Set.of("정규직", "계약직", "인턴");

    private final CareerPostingRepository repository;
    private final AptitudeQuestionRepository questionRepository;
    private final java.time.Clock clock;
    private final com.company.cms.domain.career.repository.CareerApplicationRepository applicationRepository;

    public static final String POSTED_ON_LOCKED_MESSAGE = "지원서가 들어온 공고는 게시일을 바꿀 수 없습니다. 새 채용 기간은 새 공고로 올려주세요.";

    // ── 공개 조회 ─────────────────────────────────────────────

    // group 이 null 이면 전 직군. 순서대로. 게시일 전(예약해 둔) 공고는 빼고 보여준다
    @Transactional(readOnly = true)
    public List<CareerPostingResponse> publicList(String group) {
        List<CareerPosting> rows = group == null ? repository.findAllByOrderBySortOrderAscPkAsc() : repository.findAllByPostingGroupOrderBySortOrderAscPkAsc(group);
        java.time.LocalDate today = java.time.LocalDate.now(clock);
        return rows.stream().filter(p -> !p.getPostedOn().isAfter(today)).map(CareerPostingResponse::from).toList();
    }

    // 게시일 전 공고는 공개 화면에 없는 공고다
    @Transactional(readOnly = true)
    public CareerPostingResponse publicGet(String group, String id) {
        CareerPosting posting = find(group, id);
        if (posting.getPostedOn().isAfter(java.time.LocalDate.now(clock))) throw new EntityNotFoundException("없는 공고입니다.");
        return CareerPostingResponse.from(posting);
    }

    // ── 공고 관리 ─────────────────────────────────────────────

    // group 이 null 이면 범위 안의 전부. 순서대로 한 페이지씩
    @Transactional(readOnly = true)
    public PageResponse<CareerPostingResponse> list(CareerScope scope, String group, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), size, Sort.by("sortOrder", "pk"));
        Page<CareerPosting> rows;
        if (group != null) {
            if (!scope.allows(group)) throw new AccessDeniedException(OUT_OF_SCOPE_MESSAGE);
            rows = repository.findAllByPostingGroup(group, pageable);
        } else if (scope.isAll()) {
            rows = repository.findAll(pageable);
        } else if (scope.groups().isEmpty()) {
            return new PageResponse<>(List.of(), pageable.getPageNumber(), size, 0, 0);
        } else {
            rows = repository.findAllByPostingGroupIn(scope.groups(), pageable);
        }
        java.util.Map<String, Long> counts = questionCounts(rows.getContent());
        java.util.Set<String> applied = appliedPeriods(rows.getContent());
        return PageResponse.from(rows, p -> CareerPostingResponse.from(p, counts.getOrDefault(p.getPostingGroup() + "/" + p.getSlug(), 0L).intValue(),
                applied.contains(periodKey(p.getPostingGroup(), p.getSlug(), p.getPostedOn()))));
    }

    // 지원서가 들어온 공고·채용 기간 (한 페이지 전부를 쿼리 한 번으로)
    private java.util.Set<String> appliedPeriods(List<CareerPosting> postings) {
        if (postings.isEmpty()) return java.util.Set.of();
        java.util.Set<String> groups = postings.stream().map(CareerPosting::getPostingGroup).collect(java.util.stream.Collectors.toSet());
        java.util.Set<String> keys = new java.util.HashSet<>();
        for (Object[] row : applicationRepository.findAppliedPeriods(groups)) keys.add(periodKey((String) row[0], (String) row[1], (java.time.LocalDate) row[2]));
        return keys;
    }

    private static String periodKey(String group, String id, java.time.LocalDate postedOn) {
        return group + "/" + id + "/" + postedOn;
    }

    // 공고마다 지원자가 받을 활성 문항 수 (모든 직군 공통 + 직군 공통 + 공고 전용). 쿼리 세 번으로 한 페이지 전부
    private java.util.Map<String, Long> questionCounts(List<CareerPosting> postings) {
        if (postings.isEmpty()) return java.util.Map.of();
        java.util.Set<String> groups = postings.stream().map(CareerPosting::getPostingGroup).collect(java.util.stream.Collectors.toSet());
        long common = questionRepository.countByPostingGroupIsNullAndActiveTrue();
        java.util.Map<String, Long> groupCommon = new java.util.HashMap<>();
        for (Object[] row : questionRepository.countGroupCommon(groups)) groupCommon.put((String) row[0], ((Number) row[1]).longValue());
        java.util.Map<String, Long> perPosting = new java.util.HashMap<>();
        for (Object[] row : questionRepository.countPerPosting(groups)) perPosting.put(row[0] + "/" + row[1], ((Number) row[2]).longValue());
        java.util.Map<String, Long> counts = new java.util.HashMap<>();
        for (CareerPosting p : postings) {
            String key = p.getPostingGroup() + "/" + p.getSlug();
            counts.put(key, common + groupCommon.getOrDefault(p.getPostingGroup(), 0L) + perPosting.getOrDefault(key, 0L));
        }
        return counts;
    }

    @Transactional
    public CareerPostingResponse create(CareerScope scope, CareerPostingRequest request) {
        String group = request.group();
        if (group == null || !CareerGroupDepartments.allGroups().contains(group)) throw new IllegalArgumentException("직군을 골라주세요.");
        if (!scope.allows(group)) throw new AccessDeniedException(OUT_OF_SCOPE_MESSAGE);
        if (request.id() == null || request.id().isBlank()) throw new IllegalArgumentException("공고 주소를 입력해주세요.");
        if (repository.existsByPostingGroupAndSlug(group, request.id())) throw new IllegalArgumentException(DUPLICATE_MESSAGE);
        int sortOrder = request.sortOrder() != null ? request.sortOrder() : repository.maxSortOrder() + 10;
        CareerPosting saved = repository.save(new CareerPosting(group, request.id(), content(request), sortOrder));
        return CareerPostingResponse.from(saved);
    }

    // 주소(직군·id)는 바꾸지 않는다. 요청의 group·id 는 무시한다
    @Transactional
    public CareerPostingResponse update(CareerScope scope, String group, String id, CareerPostingRequest request) {
        CareerPosting posting = findInScope(scope, group, id);
        // 같은 공고라도 게시일이 다르면 다른 채용 기간이다(재지원 기준). 지원서가 들어온 뒤 게시일을 고치면 새 기간이 열려
        // 이미 떨어진 지원자가 다시 지원·재응시할 수 있었다
        if (!request.postedOn().equals(posting.getPostedOn())
                && applicationRepository.existsByPostingGroupAndPostingIdAndPostingPostedOn(group, id, posting.getPostedOn())) {
            throw new IllegalArgumentException(POSTED_ON_LOCKED_MESSAGE);
        }
        posting.update(content(request), request.sortOrder() != null ? request.sortOrder() : posting.getSortOrder());
        return CareerPostingResponse.from(posting);
    }

    // 이 공고에만 출제하는 적성검사 문항이 있으면 지우지 않는다 (문항이 가리킬 공고가 사라진다).
    // 이미 받은 지원서는 공고 제목·기간을 따로 적어 두었으므로 공고를 지워도 채용 관리에 그대로 남는다
    @Transactional
    public void delete(CareerScope scope, String group, String id) {
        CareerPosting posting = findInScope(scope, group, id);
        long questions = questionRepository.countByPostingGroupAndPostingId(group, id);
        if (questions > 0) {
            throw new IllegalArgumentException("이 공고에만 출제하는 적성검사 문항이 " + questions + "개 있습니다. 문제 관리에서 먼저 옮기거나 지워주세요.");
        }
        repository.delete(posting);
    }

    private CareerPosting findInScope(CareerScope scope, String group, String id) {
        if (!scope.allows(group)) throw new AccessDeniedException(OUT_OF_SCOPE_MESSAGE);
        return find(group, id);
    }

    private CareerPosting find(String group, String id) {
        return repository.findByPostingGroupAndSlug(group, id).orElseThrow(() -> new EntityNotFoundException("없는 공고입니다."));
    }

    private static CareerPosting.Content content(CareerPostingRequest r) {
        if (!EMPLOYMENT_TYPES.contains(r.employmentType())) throw new IllegalArgumentException("고용 형태는 정규직·계약직·인턴 중 하나입니다.");
        if (r.deadline() != null && r.deadline().isBefore(r.postedOn())) throw new IllegalArgumentException("마감일은 게시일보다 앞설 수 없습니다.");
        return new CareerPosting.Content(r.title().strip(), r.team().strip(), r.employmentType(), r.experience().strip(), r.location().strip(),
                r.postedOn(), r.deadline(), items(r.responsibilities()), items(r.requirements()), items(r.preferred()));
    }

    // 항목은 한 줄씩 저장하므로 줄바꿈을 넣을 수 없다
    private static List<String> items(List<String> raw) {
        List<String> items = raw.stream().map(String::strip).toList();
        if (items.stream().anyMatch(String::isEmpty)) throw new IllegalArgumentException("빈 항목이 있습니다.");
        if (items.stream().anyMatch(s -> s.contains("\n") || s.contains("\r"))) throw new IllegalArgumentException("항목 안에는 줄바꿈을 넣을 수 없습니다.");
        return items;
    }
}
