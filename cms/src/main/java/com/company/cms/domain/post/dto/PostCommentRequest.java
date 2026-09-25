package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.PostComment;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// 댓글 쓰기·고치기. parentId 는 답글일 때만 (고칠 때는 무시한다)
public record PostCommentRequest(
        @NotBlank(message = "댓글 내용을 입력해주세요.")
        @Size(max = PostComment.MAX_LENGTH, message = "댓글은 1000자를 넘을 수 없습니다.") String content,
        Long parentId
) {
}
