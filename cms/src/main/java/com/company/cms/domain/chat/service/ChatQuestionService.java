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
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ChatQuestionService {

    private final ChatUnansweredQuestionRepository repository;

    @Transactional
    public void recordUnanswered(String question, Long userId) {
        String trimmed = question.strip();
        if (trimmed.length() > ChatUnansweredQuestion.MAX_LENGTH) {
            trimmed = trimmed.substring(0, ChatUnansweredQuestion.MAX_LENGTH);
        }
        repository.save(new ChatUnansweredQuestion(trimmed, normalize(trimmed), userId));
    }

    public List<UnansweredQuestionSummary> summarize() {
        return repository.summarize();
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
