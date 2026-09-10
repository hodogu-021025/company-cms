package com.company.cms.common.storage;

import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.util.Set;

// 게시글·문의 첨부파일에 공통으로 적용되는 정책. 크기 한도는 application.yml의 multipart 한도, nginx의
// client_max_body_size, 프론트 안내 문구(InquiryFormPage)와 같은 값을 전제로 한다.
public final class AttachmentPolicy {

    public static final long MAX_FILE_SIZE = 20L * 1024 * 1024;
    public static final Set<String> ALLOWED_EXTENSIONS = Set.of("pdf", "docx", "xlsx", "zip", "png", "jpg", "jpeg");

    private AttachmentPolicy() {
    }

    // 파일명에서 확장자만 소문자·영숫자로 뽑는다. 경로 조각(../)이나 특수문자는 저장 파일명에 섞이지 않게 걸러낸다.
    public static String extensionOf(String originalFilename) {
        String filename = StringUtils.cleanPath(originalFilename == null ? "" : originalFilename);
        int dotIndex = filename.lastIndexOf('.');
        String extension = dotIndex == -1 ? "" : filename.substring(dotIndex + 1);
        return extension.replaceAll("[^a-zA-Z0-9]", "").toLowerCase();
    }

    public static void validate(MultipartFile file) {
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new IllegalArgumentException("파일 크기는 20MB를 초과할 수 없습니다.");
        }
        String extension = extensionOf(file.getOriginalFilename());
        if (!ALLOWED_EXTENSIONS.contains(extension)) {
            throw new IllegalArgumentException("허용되지 않는 파일 확장자입니다: " + extension);
        }
    }
}
