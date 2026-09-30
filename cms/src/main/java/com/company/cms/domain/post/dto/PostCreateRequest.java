package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.PostStatus;
import com.company.cms.domain.post.entity.PostTag;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record PostCreateRequest(
        @NotNull(message = "카테고리를 선택해주세요.") Long categoryId,
        @NotBlank(message = "제목을 입력해주세요.") @Size(max = 255, message = "제목은 255자를 넘을 수 없습니다.") String title,
        // 세부 카테고리(말머리). 비우면 공지는 "공지", 게시판은 "일반게시판"
        PostTag tag,
        // 공지 범위: 비우면 전체 공지, 부서 이름이면 그 부서만 보는 팀 공지 (공지사항 카테고리에서만 뜻이 있다)
        @Size(max = 50, message = "부서 이름은 50자 이하여야 합니다.") String team,
        @NotBlank(message = "내용을 입력해주세요.")
        @Size(max = com.company.cms.domain.post.entity.Post.MAX_CONTENT_LENGTH, message = "내용은 20000자를 넘을 수 없습니다.") String content,
        @Size(max = 500, message = "요약은 500자를 넘을 수 없습니다.") String summary,
        PostStatus status
) {
}
