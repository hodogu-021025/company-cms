package com.company.cms.domain.approval.service;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.common.storage.AttachmentPolicy;
import com.company.cms.common.storage.FileStorageService;
import com.company.cms.common.tx.AfterTransaction;
import com.company.cms.domain.approval.entity.ApprovalAttachment;
import com.company.cms.domain.approval.entity.ApprovalDocument;
import com.company.cms.domain.approval.repository.ApprovalAttachmentRepository;
import com.company.cms.domain.post.dto.AttachmentDownload;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Clock;
import java.time.LocalDateTime;

// 결재 문서 첨부. 올리고 지우는 것은 기안자가 고칠 수 있는 상태(임시저장·회수)일 때만, 받기는 문서를 볼 수 있는 사람만
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ApprovalAttachmentService {

    public static final int MAX_ATTACHMENTS = 10;

    private final ApprovalAttachmentRepository attachmentRepository;
    private final ApprovalService approvalService;
    private final FileStorageService fileStorageService;
    private final Clock clock;

    @Transactional
    public Long upload(Long documentId, AuthenticatedUser me, MultipartFile file) {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("빈 파일은 업로드할 수 없습니다.");
        }
        AttachmentPolicy.validate(file);
        ApprovalDocument doc = approvalService.lockOwn(documentId, me);
        assertEditable(doc);
        if (attachmentRepository.countByDocumentId(documentId) >= MAX_ATTACHMENTS) {
            throw new IllegalArgumentException("첨부파일은 문서 하나에 " + MAX_ATTACHMENTS + "개까지 올릴 수 있습니다.");
        }
        String storedUrl = fileStorageService.store(file);
        // 저장이 되돌려지면 올린 파일도 지운다 (주인 없는 파일이 남지 않게)
        AfterTransaction.afterRollback(() -> fileStorageService.delete(storedUrl));
        return attachmentRepository.save(new ApprovalAttachment(documentId, file.getOriginalFilename(), storedUrl, file.getSize(),
                AttachmentPolicy.contentTypeOf(file.getOriginalFilename()), LocalDateTime.now(clock))).getId();
    }

    public AttachmentDownload download(Long attachmentId, AuthenticatedUser me) {
        ApprovalAttachment attachment = find(attachmentId);
        approvalService.assertCanView(approvalService.find(attachment.getDocumentId()), me);
        return new AttachmentDownload(fileStorageService.load(attachment.getStoredUrl()), attachment.getOriginalFilename(),
                AttachmentPolicy.contentTypeOf(attachment.getOriginalFilename()));
    }

    @Transactional
    public void delete(Long attachmentId, AuthenticatedUser me) {
        ApprovalAttachment attachment = find(attachmentId);
        ApprovalDocument doc = approvalService.lockOwn(attachment.getDocumentId(), me);
        assertEditable(doc);
        attachmentRepository.delete(attachment);
        String storedUrl = attachment.getStoredUrl();
        AfterTransaction.afterCommit(() -> fileStorageService.delete(storedUrl));
    }

    private static void assertEditable(ApprovalDocument doc) {
        if (!doc.getStatus().editable()) {
            throw new IllegalArgumentException("상신한 문서의 첨부는 바꿀 수 없습니다. 회수한 뒤 고쳐주세요.");
        }
    }

    private ApprovalAttachment find(Long id) {
        return attachmentRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("첨부파일을 찾을 수 없습니다."));
    }
}
