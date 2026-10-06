package com.company.cms.domain.audit;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;

// 관리 기록: 계정 권한·잠금·삭제, 부서, 공휴일, 게시판 설정을 누가 언제 바꿨는지 남기고, 계정 관리 화면이 최근 기록을 읽는다.
// 관리 화면의 각 동작이 성공한 뒤에 컨트롤러가 남긴다
@Service
@RequiredArgsConstructor
public class AdminAuditService {

    public static final int PAGE_SIZE = 10;

    private final AdminAuditLogRepository repository;
    private final UserRepository userRepository;
    private final Clock clock;

    @Transactional
    public void record(AuthenticatedUser actor, String action, String target, String detail) {
        repository.save(new AdminAuditLog(actor.userId(), userLabel(actor.userId()), action,
                cut(target, 200), detail == null ? null : cut(detail, 500), LocalDateTime.now(clock)));
    }

    // "홍길동(hong)". 계정이 없으면 "#번호" (지우기 전에 불러 이름을 남긴다)
    @Transactional(readOnly = true)
    public String userLabel(Long userId) {
        return userRepository.findById(userId).map(u -> u.getFullName() + "(" + u.getUsername() + ")").orElse("#" + userId);
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminAuditLogResponse> list(int page) {
        return PageResponse.from(repository.findAllByOrderByIdDesc(PageRequest.of(Math.max(page, 0), PAGE_SIZE)), AdminAuditLogResponse::from);
    }

    private static String cut(String text, int max) {
        return text.length() <= max ? text : text.substring(0, max);
    }

    public record AdminAuditLogResponse(Long id, String actorName, String action, String target, String detail, LocalDateTime createdAt) {
        static AdminAuditLogResponse from(AdminAuditLog log) {
            return new AdminAuditLogResponse(log.getId(), log.getActorName(), log.getAction(), log.getTarget(), log.getDetail(), log.getCreatedAt());
        }
    }
}
