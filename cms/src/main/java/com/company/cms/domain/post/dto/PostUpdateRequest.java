package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.PostTag;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PostUpdateRequest(
        @NotBlank(message = "제목을 입력해주세요.") @Size(max = 255, message = "제목은 255자를 넘을 수 없습니다.") String title,
        // 세부 카테고리(말머리). 비우면 그대로 둔다
        PostTag tag,
        @NotBlank(message = "내용을 입력해주세요.") String content,
        @Size(max = 500, message = "요약은 500자를 넘을 수 없습니다.") String summary
) {
}
