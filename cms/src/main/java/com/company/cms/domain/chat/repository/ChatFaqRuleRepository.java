package com.company.cms.domain.chat.repository;

import com.company.cms.domain.chat.entity.ChatFaqRule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ChatFaqRuleRepository extends JpaRepository<ChatFaqRule, Long> {

    List<ChatFaqRule> findByActiveTrueOrderByIdAsc();

    org.springframework.data.domain.Page<ChatFaqRule> findAllByOrderByUpdatedAtDesc(org.springframework.data.domain.Pageable pageable);
}
