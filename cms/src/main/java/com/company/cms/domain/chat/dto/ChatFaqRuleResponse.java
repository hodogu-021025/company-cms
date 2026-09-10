package com.company.cms.domain.chat.dto;

import com.company.cms.domain.chat.entity.ChatFaqRule;

import java.time.LocalDateTime;
import java.util.List;

public record ChatFaqRuleResponse(
        Long id,
        List<String> keywords,
        String answer,
        String linkLabel,
        String linkTo,
        boolean active,
        LocalDateTime updatedAt
) {
    public static ChatFaqRuleResponse from(ChatFaqRule rule) {
        return new ChatFaqRuleResponse(
                rule.getId(), rule.keywordList(), rule.getAnswer(), rule.getLinkLabel(), rule.getLinkTo(),
                rule.isActive(), rule.getUpdatedAt());
    }
}
