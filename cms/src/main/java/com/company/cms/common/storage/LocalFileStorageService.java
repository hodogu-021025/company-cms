package com.company.cms.common.storage;

import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

// 로컬 디스크 저장소. file.storage 가 없거나 local 일 때(개발·테스트 기본값) 쓰인다. 공유 저장소는 S3FileStorageService.
@Service
@ConditionalOnProperty(prefix = "file", name = "storage", havingValue = "local", matchIfMissing = true)
public class LocalFileStorageService implements FileStorageService {

    private final Path uploadDir;

    public LocalFileStorageService(@Value("${file.upload-dir}") String uploadDir) {
        this.uploadDir = Paths.get(uploadDir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.uploadDir);
        } catch (IOException e) {
            throw new UncheckedIOException("업로드 디렉터리를 생성할 수 없습니다.", e);
        }
    }

    @Override
    public String store(MultipartFile file) {
        String extension = extractExtension(file.getOriginalFilename());
        String storedFilename = UUID.randomUUID() + (extension.isEmpty() ? "" : "." + extension);
        Path targetPath = uploadDir.resolve(storedFilename);

        try (InputStream in = file.getInputStream()) {
            // 기동 후 누군가(운영자 정리, 테스트 정리 등) 업로드 폴더를 지웠어도 저장이 실패하지 않게 매번 보장한다.
            Files.createDirectories(uploadDir);
            Files.copy(in, targetPath, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new UncheckedIOException("파일 저장에 실패했습니다.", e);
        }

        return "/files/" + storedFilename;
    }

    @Override
    public Resource load(String storedUrl) {
        String filename = storedUrl.substring(storedUrl.lastIndexOf('/') + 1);
        Path filePath = uploadDir.resolve(filename);

        try {
            Resource resource = new UrlResource(filePath.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                throw new EntityNotFoundException("파일을 찾을 수 없습니다.");
            }
            return resource;
        } catch (MalformedURLException e) {
            throw new UncheckedIOException(new IOException(e));
        }
    }

    @Override
    public void delete(String storedUrl) {
        String filename = storedUrl.substring(storedUrl.lastIndexOf('/') + 1);
        try {
            Files.deleteIfExists(uploadDir.resolve(filename));
        } catch (IOException e) {
            throw new UncheckedIOException("파일 삭제에 실패했습니다.", e);
        }
    }

    private String extractExtension(String originalFilename) {
        String filename = StringUtils.cleanPath(originalFilename == null ? "" : originalFilename);
        int dotIndex = filename.lastIndexOf('.');
        String extension = dotIndex == -1 ? "" : filename.substring(dotIndex + 1);
        return extension.replaceAll("[^a-zA-Z0-9]", "").toLowerCase();
    }
}
