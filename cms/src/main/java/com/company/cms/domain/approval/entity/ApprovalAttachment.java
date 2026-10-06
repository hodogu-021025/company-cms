package com.company.cms.domain.approval.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

// 결재 문서 첨부 (게시판 첨부와 같은 저장소·정책)
@Entity
@Table(name = "approval_attachments")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ApprovalAttachment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "attachment_id")
    private Long id;

    @Column(name = "document_id", nullable = false)
    private Long documentId;

    @Column(name = "original_filename", length = 255, nullable = false)
    private String originalFilename;

    @Column(name = "stored_url", length = 500, nullable = false)
    private String storedUrl;

    @Column(name = "file_size", nullable = false)
    private Long fileSize;

    @Column(name = "content_type", length = 100, nullable = false)
    private String contentType;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public ApprovalAttachment(Long documentId, String originalFilename, String storedUrl, Long fileSize, String contentType, LocalDateTime createdAt) {
        this.documentId = documentId;
        this.originalFilename = originalFilename;
        this.storedUrl = storedUrl;
        this.fileSize = fileSize;
        this.contentType = contentType;
        this.createdAt = createdAt;
    }
}
