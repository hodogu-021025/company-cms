package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.PostStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record PostCreateRequest(
        @NotNull(message = "카테고리를 선택해주세요.") Long categoryId,
        @NotBlank(message = "제목을 입력해주세요.") @Size(max = 255, message = "제목은 255자를 넘을 수 없습니다.") String title,
        @NotBlank(message = "내용을 입력해주세요.") String content,
        @Size(max = 500, message = "요약은 500자를 넘을 수 없습니다.") String summary,
        PostStatus status
) {
}
