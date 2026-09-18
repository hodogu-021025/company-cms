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

    // 챗봇이 읽는 공개 목록: 활성 규칙만. 챗봇을 여는 방문자마다 읽으므로 캐시하고, 관리자가 규칙을 바꾸면 지운다
    @Cacheable(cacheNames = "chatRules")
    public List<ChatFaqRuleResponse> activeRules() {
        return repository.findByActiveTrueOrderByIdAsc().stream().map(ChatFaqRuleResponse::from).toList();
    }

    public List<ChatFaqRuleResponse> allRules() {
        return repository.findAllByOrderByUpdatedAtDesc().stream().map(ChatFaqRuleResponse::from).toList();
    }

    // 규칙을 만들면서 그 계기가 된 미응답 질문 묶음도 같은 트랜잭션에서 지운다.
    @Transactional
    @CacheEvict(cacheNames = "chatRules", allEntries = true)
    public ChatFaqRuleResponse create(ChatFaqRuleRequest request) {
        ChatFaqRule rule = repository.save(new ChatFaqRule(
                cleanKeywords(request.keywords()), request.answer().strip(),
                request.linkLabel(), request.linkTo(), request.isActive()));
        if (request.resolveQuestion() != null && !request.resolveQuestion().isBlank()) {
            questionService.deleteGroup(request.resolveQuestion());
        }
        return ChatFaqRuleResponse.from(rule);
    }

    @Transactional
    @CacheEvict(cacheNames = "chatRules", allEntries = true)
    public ChatFaqRuleResponse update(Long id, ChatFaqRuleRequest request) {
        ChatFaqRule rule = find(id);
        rule.update(cleanKeywords(request.keywords()), request.answer().strip(),
                request.linkLabel(), request.linkTo(), request.isActive());
        return ChatFaqRuleResponse.from(rule);
    }

    @Transactional
    @CacheEvict(cacheNames = "chatRules", allEntries = true)
    public void delete(Long id) {
        repository.delete(find(id));
    }

    private ChatFaqRule find(Long id) {
        return repository.findById(id).orElseThrow(() -> new EntityNotFoundException("답변 규칙을 찾을 수 없습니다."));
    }

    private static List<String> cleanKeywords(List<String> keywords) {
        return keywords.stream().map(String::strip).filter(k -> !k.isEmpty()).distinct().toList();
    }
}
