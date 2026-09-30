package com.company.cms.common.storage;

import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;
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

    // 확장자별 응답 형식. 브라우저가 보낸 Content-Type 은 조작할 수 있어(.png 인데 text/html 등) 저장·응답에 쓰지 않고
    // 확장자에서 정한다. 표에 없는 확장자(예전 파일 등)는 내려받기만 되는 octet-stream 이다
    private static final Map<String, String> CONTENT_TYPES = Map.ofEntries(
            Map.entry("pdf", "application/pdf"),
            Map.entry("doc", "application/msword"),
            Map.entry("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            Map.entry("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            Map.entry("pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
            Map.entry("hwp", "application/x-hwp"),
            Map.entry("hwpx", "application/hwp+zip"),
            Map.entry("zip", "application/zip"),
            Map.entry("png", "image/png"),
            Map.entry("jpg", "image/jpeg"),
            Map.entry("jpeg", "image/jpeg"));
    public static final String DEFAULT_CONTENT_TYPE = "application/octet-stream";

    public static String contentTypeOf(String filename) {
        return CONTENT_TYPES.getOrDefault(extensionOf(filename), DEFAULT_CONTENT_TYPE);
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
