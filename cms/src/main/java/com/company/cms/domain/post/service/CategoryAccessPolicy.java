package com.company.cms.domain.post.service;

import com.company.cms.domain.post.entity.CategoryAccessLevel;
import org.springframework.security.access.AccessDeniedException;

import java.util.Set;

// Post와 PostAttachment 둘 다 "카테고리 접근등급 대비 조회자 권한" 체크가 필요해 공통으로 뽑음.
public final class CategoryAccessPolicy {

    private CategoryAccessPolicy() {
    }

    public static void assertReadable(CategoryAccessLevel required, Set<String> viewerRoles) {
        if (!isReadable(required, viewerRoles)) {
            throw new AccessDeniedException("이 게시판에 접근할 권한이 없습니다.");
        }
    }

    public static boolean isReadable(CategoryAccessLevel required, Set<String> viewerRoles) {
        return switch (required) {
            case PUBLIC -> true;
            case EMPLOYEE -> viewerRoles.contains("ROLE_EMPLOYEE") || viewerRoles.contains("ROLE_ADMIN");
            case ADMIN -> viewerRoles.contains("ROLE_ADMIN");
        };
    }
}
