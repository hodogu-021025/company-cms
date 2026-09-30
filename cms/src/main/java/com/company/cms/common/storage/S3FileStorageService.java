package com.company.cms.common.storage;

import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

// 첨부파일을 S3 호환 오브젝트 스토리지(Oracle Cloud Object Storage)에 저장한다. file.storage=s3 일 때만 켜진다.
// DB(Aiven)는 여러 PC·서버가 공유하는데 파일만 각자의 로컬 디스크에 두면 다른 곳에서 올린 첨부파일을 못 받으므로,
// 파일도 한 곳(버킷)에 모은다. stored_url 형식은 로컬 저장소와 같은 "/files/<uuid>.<ext>" 를 유지해
// 기존 DB 행과 컨트롤러 코드를 바꾸지 않는다 (마지막 경로 조각이 오브젝트 키).
@Service
@ConditionalOnProperty(prefix = "file", name = "storage", havingValue = "s3")
public class S3FileStorageService implements FileStorageService {

    private final S3Client s3;
    private final String bucket;

    public S3FileStorageService(
            @Value("${file.s3.endpoint}") String endpoint,
            @Value("${file.s3.region}") String region,
            @Value("${file.s3.bucket}") String bucket,
            @Value("${file.s3.access-key}") String accessKey,
            @Value("${file.s3.secret-key}") String secretKey) {
        this.bucket = bucket;
        this.s3 = S3Client.builder()
                .endpointOverride(URI.create(endpoint))
                .region(Region.of(region))
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey)))
                // OCI의 S3 호환 API는 가상 호스트 방식(bucket.host)이 아니라 경로 방식(host/bucket)만 지원한다.
                .serviceConfiguration(S3Configuration.builder()
                        .pathStyleAccessEnabled(true)
                        .chunkedEncodingEnabled(false)
                        .build())
                // SDK 2.30+는 기본으로 CRC32 무결성 체크섬을 붙이는데 S3 호환 스토리지는 이를 거부하는 경우가 있다.
                .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
                .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
                .build();
    }

    @Override
    public String store(MultipartFile file) {
        String extension = AttachmentPolicy.extensionOf(file.getOriginalFilename());
        String key = UUID.randomUUID() + (extension.isEmpty() ? "" : "." + extension);

        try (InputStream in = file.getInputStream()) {
            s3.putObject(
                    PutObjectRequest.builder()
                            .bucket(bucket)
                            .key(key)
                            .contentType(AttachmentPolicy.contentTypeOf(file.getOriginalFilename()))
                            .contentLength(file.getSize())
                            .build(),
                    RequestBody.fromInputStream(in, file.getSize()));
        } catch (IOException e) {
            throw new UncheckedIOException("파일 저장에 실패했습니다.", e);
        }

        return "/files/" + key;
    }

    @Override
    public Resource load(String storedUrl) {
        String key = keyOf(storedUrl);
        try {
            ResponseInputStream<GetObjectResponse> object =
                    s3.getObject(GetObjectRequest.builder().bucket(bucket).key(key).build());
            long length = object.response().contentLength() == null ? -1 : object.response().contentLength();
            // InputStreamResource.contentLength()는 스트림을 끝까지 읽어 길이를 재므로(다운로드 시 스트림 소진),
            // 오브젝트 메타데이터의 길이를 그대로 돌려주도록 덮어쓴다.
            return new InputStreamResource(object, key) {
                @Override
                public long contentLength() {
                    return length;
                }
            };
        } catch (NoSuchKeyException e) {
            throw new EntityNotFoundException("파일을 찾을 수 없습니다.");
        }
    }

    @Override
    public void delete(String storedUrl) {
        s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(keyOf(storedUrl)).build());
    }

    // 로컬 디스크의 파일을 같은 이름의 키로 올린다. 이미 있으면 건너뛰고 false. (UploadsToS3Migration 이 쓴다)
    public boolean uploadIfAbsent(Path file) throws IOException {
        String key = file.getFileName().toString();
        // 존재 확인은 HEAD 가 아니라 첫 바이트만 받는 GET 으로 한다. OCI 의 S3 호환 API 는 HEAD 를 403 으로 거절하는 경우가 있고,
        // GET 은 load() 와 같은 경로라 권한이 확실하다.
        try (ResponseInputStream<GetObjectResponse> probe =
                     s3.getObject(GetObjectRequest.builder().bucket(bucket).key(key).range("bytes=0-0").build())) {
            probe.abort();
            return false;
        } catch (NoSuchKeyException e) {
            // 없으니 올린다
        }
        String contentType = Files.probeContentType(file);
        s3.putObject(
                PutObjectRequest.builder()
                        .bucket(bucket)
                        .key(key)
                        .contentType(contentType == null ? "application/octet-stream" : contentType)
                        .contentLength(Files.size(file))
                        .build(),
                RequestBody.fromFile(file));
        return true;
    }

    private static String keyOf(String storedUrl) {
        return storedUrl.substring(storedUrl.lastIndexOf('/') + 1);
    }
}
