package com.company.cms.domain.career.service;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.domain.career.dto.AptitudeQuestionRequest;
import com.company.cms.domain.career.dto.AptitudeQuestionResponse;
import com.company.cms.domain.career.entity.AptitudeQuestion;
import com.company.cms.domain.career.repository.AptitudeQuestionRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

// 검사 관리: 적성검사 문항의 등록·수정·삭제. 관리자는 모든 직군과 공통 문항, 팀장은 자기 부서 직군의 문항만 다룬다
@Service
@RequiredArgsConstructor
public class AptitudeQuestionService {

    public static final String OUT_OF_SCOPE_MESSAGE = "우리 팀 직군의 문항만 다룰 수 있습니다.";
    public static final String SERVED_EDIT_MESSAGE = "이미 출제된 문항은 문항·보기·정답·필수 여부·가산점을 고칠 수 없습니다. 비활성으로 돌리고 새 문항을 만들어 주세요.";
    public static final String SERVED_DELETE_MESSAGE = "이미 출제된 문항은 지울 수 없습니다. 비활성으로 돌려 주세요.";

    private final AptitudeQuestionRepository repository;
    private final CareerPostingCatalog catalog;
    private final com.company.cms.domain.career.repository.CareerPostingRepository postingRepository;

    // group 이 null 이면 범위 안의 전부 (관리자는 공통 문항까지). "common" 은 모든 직군 공통 문항만.
    // posting 은 직군을 골랐을 때의 세부: null 이면 그 직군 전부, "common" 은 직군 공통만, 아니면 그 공고 것만.
    // 출제 순서, 같은 순서면 등록 순으로 한 페이지씩
    @Transactional(readOnly = true)
    public PageResponse<AptitudeQuestionResponse> list(CareerScope scope, String group, String posting, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), size, Sort.by("sortOrder", "id"));
        Page<AptitudeQuestion> rows;
        if ("common".equals(group)) {
            if (!scope.isAll()) throw new AccessDeniedException(OUT_OF_SCOPE_MESSAGE);
            rows = repository.findAllByPostingGroupIsNull(pageable);
        } else if (group != null) {
            if (!scope.allows(group)) throw new AccessDeniedException(OUT_OF_SCOPE_MESSAGE);
            if (posting == null) rows = repository.findAllByPostingGroup(group, pageable);
            else if ("common".equals(posting)) rows = repository.findAllByPostingGroupAndPostingIdIsNull(group, pageable);
            else rows = repository.findAllByPostingGroupAndPostingId(group, posting, pageable);
        } else if (scope.isAll()) {
            rows = repository.findAll(pageable);
        } else if (scope.groups().isEmpty()) {
            return new PageResponse<>(List.of(), pageable.getPageNumber(), size, 0, 0);
        } else {
            rows = repository.findAllByPostingGroupIn(scope.groups(), pageable);
        }
        // 공고 제목은 이 페이지에 나온 직군의 공고를 한 번에 읽어 붙인다 (문항마다 따로 읽지 않는다)
        java.util.Set<String> groups = rows.getContent().stream()
                .filter(q -> q.getPostingId() != null).map(AptitudeQuestion::getPostingGroup).collect(java.util.stream.Collectors.toSet());
        java.util.Map<String, String> titles = groups.isEmpty() ? java.util.Map.of()
                : postingRepository.findAllByPostingGroupIn(groups).stream()
                        .collect(java.util.stream.Collectors.toMap(p -> p.getPostingGroup() + "/" + p.getSlug(),
                                com.company.cms.domain.career.entity.CareerPosting::getTitle, (a, b) -> a));
        return PageResponse.from(rows, q -> AptitudeQuestionResponse.from(q,
                q.getPostingId() == null ? null : titles.getOrDefault(q.getPostingGroup() + "/" + q.getPostingId(), q.getPostingId())));
    }

    private AptitudeQuestionResponse toResponse(AptitudeQuestion q) {
        String title = q.getPostingId() == null ? null
                : catalog.find(q.getPostingGroup(), q.getPostingId()).map(CareerPostingCatalog.Posting::title).orElse(q.getPostingId());
        return AptitudeQuestionResponse.from(q, title);
    }

    @Transactional
    public AptitudeQuestionResponse create(CareerScope scope, AptitudeQuestionRequest request) {
        validate(scope, request);
        AptitudeQuestion saved = repository.save(new AptitudeQuestion(
                request.postingGroup(), request.postingId(), request.required(), request.question().strip(), joinChoices(request.choices()),
                request.answerIndex(), pointsOf(request), request.active() == null || request.active(),
                request.sortOrder() == null ? 0 : request.sortOrder()));
        return toResponse(saved);
    }

    @Transactional
    public AptitudeQuestionResponse update(CareerScope scope, Long id, AptitudeQuestionRequest request) {
        AptitudeQuestion question = find(scope, id);
        validate(scope, request);
        // 출제된 문항은 채점에 쓰이는 내용을 바꾸지 않는다 (진행 중인 응시의 채점과 지난 답안 보기가 달라지지 않게).
        // 직군·공고·활성·순서는 앞으로의 출제에만 쓰이므로 바꿀 수 있다
        if (question.isServed() && (!question.getQuestion().equals(request.question().strip())
                || !question.getChoices().equals(joinChoices(request.choices()))
                || question.getAnswerIndex() != request.answerIndex()
                || question.isRequired() != request.required()
                // 필수 문항은 점수가 없다(0). 처음 넣은 필수 문항이 1점으로 들어가 있어(V60 에서 바로잡음) 비활성화·순서 변경까지 막혔다
                || (!request.required() && question.getPoints() != pointsOf(request)))) {
            throw new IllegalArgumentException(SERVED_EDIT_MESSAGE);
        }
        question.update(request.postingGroup(), request.postingId(), request.required(), request.question().strip(), joinChoices(request.choices()),
                request.answerIndex(), pointsOf(request), request.active() == null || request.active(),
                request.sortOrder() == null ? question.getSortOrder() : request.sortOrder());
        return toResponse(question);
    }

    // 지난 응시 기록은 문항 id 만 갖고 있어, 지운 문항은 답안 보기에서 빠진다 (채점 결과는 이미 저장돼 있어 그대로)
    @Transactional
    public void delete(CareerScope scope, Long id) {
        AptitudeQuestion question = find(scope, id);
        if (question.isServed()) throw new IllegalArgumentException(SERVED_DELETE_MESSAGE);
        repository.delete(question);
    }

    private AptitudeQuestion find(CareerScope scope, Long id) {
        AptitudeQuestion question = repository.findById(id).orElseThrow(() -> new EntityNotFoundException("문항을 찾을 수 없습니다."));
        if (!scope.allows(question.getPostingGroup())) throw new AccessDeniedException(OUT_OF_SCOPE_MESSAGE);
        return question;
    }

    private void validate(CareerScope scope, AptitudeQuestionRequest request) {
        if (request.postingGroup() != null && !CareerGroupDepartments.allGroups().contains(request.postingGroup())) {
            throw new IllegalArgumentException("직군이 올바르지 않습니다.");
        }
        if (!scope.allows(request.postingGroup())) throw new AccessDeniedException(OUT_OF_SCOPE_MESSAGE);
        // 공고는 직군을 골랐을 때만, 그 직군의 실제 공고여야 한다
        if (request.postingId() != null) {
            if (request.postingGroup() == null) throw new IllegalArgumentException("모든 직군 공통 문항에는 공고를 붙일 수 없습니다.");
            if (catalog.find(request.postingGroup(), request.postingId()).isEmpty()) throw new IllegalArgumentException("그 직군에 없는 공고입니다.");
        }
        List<String> choices = request.choices().stream().map(String::strip).toList();
        if (choices.stream().anyMatch(String::isEmpty)) throw new IllegalArgumentException("빈 보기가 있습니다.");
        if (choices.stream().anyMatch(c -> c.contains("\n"))) throw new IllegalArgumentException("보기에는 줄바꿈을 넣을 수 없습니다.");
        if (request.answerIndex() >= choices.size()) throw new IllegalArgumentException("정답은 보기 중 하나여야 합니다.");
    }

    private static String joinChoices(List<String> choices) {
        return String.join("\n", choices.stream().map(String::strip).toList());
    }

    // 필수 문항은 점수가 없다(틀리면 불합격). 가산점 문항은 적지 않으면 1점
    private static int pointsOf(AptitudeQuestionRequest request) {
        if (request.required()) return 0;
        return request.points() == null ? 1 : request.points();
    }
}
