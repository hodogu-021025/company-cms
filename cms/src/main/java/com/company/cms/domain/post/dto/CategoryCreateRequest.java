package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.CategoryAccessLevel;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CategoryCreateRequest(
        @NotBlank(message = "카테고리 이름을 입력해주세요.") String name,
        @NotBlank(message = "슬러그를 입력해주세요.") String slug,
        @NotNull(message = "접근 등급을 선택해주세요.") CategoryAccessLevel accessLevel,
        int sortOrder
) {
}
