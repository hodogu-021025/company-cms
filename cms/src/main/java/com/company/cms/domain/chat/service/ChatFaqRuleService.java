package com.company.cms.domain.chat.service;

import jakarta.persistence.EntityNotFoundException;
import com.company.cms.domain.chat.dto.ChatFaqRuleRequest;
import com.company.cms.domain.chat.dto.ChatFaqRuleResponse;
import com.company.cms.domain.chat.entity.ChatFaqRule;
import com.company.cms.domain.chat.repository.ChatFaqRuleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ChatFaqRuleService {

    private final ChatFaqRuleRepository repository;
    private final ChatQuestionService questionService;
    private final org.springframework.cache.CacheManager cacheManager;

    static final String RULES_CACHE = "chatRules";

    // 챗봇이 읽는 공개 목록: 활성 규칙만. 챗봇을 여는 방문자마다 읽으므로 캐시하고, 관리자가 규칙을 바꾸면 지운다
    @Cacheable(cacheNames = RULES_CACHE)
    public List<ChatFaqRuleResponse> activeRules() {
        return repository.findByActiveTrueOrderByIdAsc().stream().map(ChatFaqRuleResponse::from).toList();
    }

    // 관리자 목록 (최근 수정 순, 10개씩)
    public com.company.cms.common.dto.PageResponse<ChatFaqRuleResponse> allRules(int page, int size) {
        return com.company.cms.common.dto.PageResponse.from(
                repository.findAllByOrderByUpdatedAtDesc(org.springframework.data.domain.PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 50))),
                ChatFaqRuleResponse::from);
    }

    // 규칙을 만들면서 그 계기가 된 미응답 질문 묶음도 같은 트랜잭션에서 지운다.
    @Transactional
    public ChatFaqRuleResponse create(ChatFaqRuleRequest request) {
        evictRulesAfterCommit();
        ChatFaqRule rule = repository.save(new ChatFaqRule(
                cleanKeywords(request.keywords()), request.answer().strip(),
                request.linkLabel(), request.linkTo(), request.isActive()));
        if (request.resolveQuestion() != null && !request.resolveQuestion().isBlank()) {
            questionService.deleteGroup(request.resolveQuestion());
        }
        return ChatFaqRuleResponse.from(rule);
    }

    @Transactional
    public ChatFaqRuleResponse update(Long id, ChatFaqRuleRequest request) {
        evictRulesAfterCommit();
        ChatFaqRule rule = find(id);
        rule.update(cleanKeywords(request.keywords()), request.answer().strip(),
                request.linkLabel(), request.linkTo(), request.isActive());
        return ChatFaqRuleResponse.from(rule);
    }

    @Transactional
    public void delete(Long id) {
        evictRulesAfterCommit();
        repository.delete(find(id));
    }

    private ChatFaqRule find(Long id) {
        return repository.findById(id).orElseThrow(() -> new EntityNotFoundException("답변 규칙을 찾을 수 없습니다."));
    }

    // 키워드는 쉼표로 이어 한 칸(500자)에 저장한다. 넘치면 DB 오류(500) 대신 알아볼 수 있는 400 으로
    private static List<String> cleanKeywords(List<String> keywords) {
        List<String> cleaned = keywords.stream().map(String::strip).filter(k -> !k.isEmpty()).distinct().toList();
        if (String.join(",", cleaned).length() > ChatFaqRule.MAX_KEYWORDS_LENGTH) {
            throw new IllegalArgumentException("키워드를 모두 합쳐 " + ChatFaqRule.MAX_KEYWORDS_LENGTH + "자 이내로 줄여주세요.");
        }
        return cleaned;
    }

    // 캐시(공개 규칙 목록)는 저장이 확정된 뒤에 지운다. 트랜잭션 중에 지우면, 커밋 전에 들어온 공개 목록 요청이
    // 옛 규칙을 다시 캐시에 넣어 5분 동안 바뀐 규칙이 챗봇에 안 보일 수 있다
    private void evictRulesAfterCommit() {
        Runnable evict = () -> {
            var cache = cacheManager.getCache(RULES_CACHE);
            if (cache != null) cache.clear();
        };
        if (org.springframework.transaction.support.TransactionSynchronizationManager.isSynchronizationActive()) {
            org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                    new org.springframework.transaction.support.TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            evict.run();
                        }
                    });
        } else {
            evict.run();
        }
    }
}
