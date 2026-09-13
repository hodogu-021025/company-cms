package com.company.cms.domain.post.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

// 사용자가 글을 열어 본 기록. 행은 PostReadRepository.insertIgnore 로만 만든다 (겹치는 요청에도 한 번만).
// 목록에서 "N"(새 글) 표시를 뺄지 정하는 데 쓴다.
@Entity
@Table(name = "post_reads")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class PostRead {

    @EmbeddedId
    private PostReadId id;

    @Column(name = "read_at", nullable = false)
    private LocalDateTime readAt;
}
