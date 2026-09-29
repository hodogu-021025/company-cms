package com.company.cms.domain.chat.service;

import com.company.cms.domain.chat.dto.UnansweredQuestionSummary;
import com.company.cms.domain.chat.entity.ChatUnansweredQuestion;
import com.company.cms.domain.chat.repository.ChatUnansweredQuestionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
@Transactional(readOnly = true)
public class ChatQuestionService {

    public static final String TOO_MANY_MESSAGE = "질문이 너무 잦습니다. 잠시 뒤에 다시 시도해주세요.";

    private final ChatUnansweredQuestionRepository repository;
    // 로그인 없이 받는 보고라, 한 곳(IP)에서 끝없이 쌓지 못하게 한 시간에 보낼 수 있는 수를 둔다
    private final com.company.cms.domain.user.service.SendRateLimiter ipLimiter;

    public ChatQuestionService(ChatUnansweredQuestionRepository repository,
                               @org.springframework.beans.factory.annotation.Value("${chat.unanswered.max-per-ip-per-hour:30}") int maxPerIpPerHour) {
        this.repository = repository;
        this.ipLimiter = new com.company.cms.domain.user.service.SendRateLimiter(maxPerIpPerHour, java.time.Duration.ofHours(1));
    }

    @Transactional
    public void recordUnanswered(String question, Long userId, String clientIp) {
        if (clientIp != null && !ipLimiter.tryAcquire(clientIp)) {
            throw new com.company.cms.common.exception.TooManyRequestsException(TOO_MANY_MESSAGE);
        }
        String trimmed = question.strip();
        if (trimmed.length() > ChatUnansweredQuestion.MAX_LENGTH) {
            trimmed = trimmed.substring(0, ChatUnansweredQuestion.MAX_LENGTH);
        }
        repository.save(new ChatUnansweredQuestion(trimmed, normalize(trimmed), userId));
    }

    // 관리자 목록 (자주 들어온 순, 10개씩)
    public com.company.cms.common.dto.PageResponse<UnansweredQuestionSummary> summarize(int page, int size) {
        return com.company.cms.common.dto.PageResponse.from(
                repository.summarize(org.springframework.data.domain.PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 50))),
                java.util.function.Function.identity());
    }

    // 관리자가 규칙을 추가한 뒤 같은 질문 묶음을 한 번에 지운다. 지운 건수를 돌려준다.
    @Transactional
    public int deleteGroup(String normalizedQuestion) {
        return repository.deleteByNormalizedQuestion(normalize(normalizedQuestion));
    }

    // "요금제 알려줘?", "요금제  알려줘 !" 처럼 사소하게 다른 질문을 같은 묶음으로 세기 위한 정규화:
    // 소문자, 연속 공백 하나로, 앞뒤 공백과 끝의 문장부호 제거.
    static String normalize(String question) {
        return question.strip()
                .toLowerCase(Locale.ROOT)
                .replaceAll("\\s+", " ")
                .replaceAll("[\\s?!.~]+$", "");
    }
}
