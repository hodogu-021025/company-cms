package com.company.cms.domain.post.service;

import com.company.cms.common.storage.AttachmentPolicy;
import com.company.cms.common.storage.FileStorageService;
import com.company.cms.domain.post.dto.AttachmentDownload;
import com.company.cms.domain.post.entity.Post;
import com.company.cms.domain.post.entity.PostAttachment;
import com.company.cms.domain.post.repository.PostAttachmentRepository;
import com.company.cms.domain.post.repository.PostRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.Set;


@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PostAttachmentService {

    // 글 하나에 올릴 수 있는 첨부 수 (화면의 첨부 칸도 같은 값)
    public static final int MAX_ATTACHMENTS_PER_POST = 10;

    private final PostAttachmentRepository postAttachmentRepository;
    private final PostRepository postRepository;
    private final PostService postService;
    private final FileStorageService fileStorageService;

    @Transactional
    public Long uploadAttachment(Long postId, Long requesterId, boolean isAdmin, MultipartFile file) {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("빈 파일은 업로드할 수 없습니다.");
        }
        AttachmentPolicy.validate(file);

        Post post = postRepository.findByIdAndDeletedAtIsNull(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."));

        assertOwnerOrAdmin(post, requesterId, isAdmin);
        if (postAttachmentRepository.countByPostId(postId) >= MAX_ATTACHMENTS_PER_POST) {
            throw new IllegalArgumentException("첨부파일은 글 하나에 " + MAX_ATTACHMENTS_PER_POST + "개까지 올릴 수 있습니다.");
        }

        String storedUrl = fileStorageService.store(file);

        PostAttachment attachment = PostAttachment.builder()
                .post(post)
                .originalFilename(file.getOriginalFilename())
                .storedUrl(storedUrl)
                .fileSize(file.getSize())
                .contentType(com.company.cms.common.storage.AttachmentPolicy.contentTypeOf(file.getOriginalFilename()))
                .build();

        return postAttachmentRepository.save(attachment).getId();
    }

    // 그 글을 볼 수 있는 사람만 받는다: 삭제된 글이면 없음, 임시저장 글은 작성자·관리자만, 카테고리 등급·팀 공지 (PostService.readablePost)
    public AttachmentDownload downloadAttachment(Long attachmentId, Set<String> viewerRoles, Long viewerId) {
        PostAttachment attachment = postAttachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new EntityNotFoundException("첨부파일을 찾을 수 없습니다."));

        postService.readablePost(attachment.getPost().getId(), viewerRoles, viewerId);

        return new AttachmentDownload(
                fileStorageService.load(attachment.getStoredUrl()),
                attachment.getOriginalFilename(),
                com.company.cms.common.storage.AttachmentPolicy.contentTypeOf(attachment.getOriginalFilename()));
    }

    @Transactional
    public void deleteAttachment(Long attachmentId, Long requesterId, boolean isAdmin) {
        PostAttachment attachment = postAttachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new EntityNotFoundException("첨부파일을 찾을 수 없습니다."));

        assertOwnerOrAdmin(attachment.getPost(), requesterId, isAdmin);

        fileStorageService.delete(attachment.getStoredUrl());
        postAttachmentRepository.delete(attachment);
    }

    private void assertOwnerOrAdmin(Post post, Long requesterId, boolean isAdmin) {
        if (isAdmin) {
            return;
        }
        if (!post.getAuthor().getId().equals(requesterId)) {
            throw new AccessDeniedException("본인이 작성한 게시글의 첨부파일만 관리할 수 있습니다.");
        }
    }
}
