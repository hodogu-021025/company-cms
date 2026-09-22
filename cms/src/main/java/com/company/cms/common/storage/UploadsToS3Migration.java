package com.company.cms.common.storage;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.stream.Stream;

// 로컬 디스크(file.upload-dir)에만 남아 있는 첨부파일을 버킷으로 한 번에 올리는 일회성 작업.
// 저장소를 로컬 → s3 로 바꾼 PC 에서 그 전에 올렸던 파일(DB 행은 공유 DB에 있는데 파일은 이 PC 에만 있는 것)을 옮길 때 쓴다.
//   gradlew bootRun --args="--file.migrate-uploads-to-s3=true"   (file.storage=s3 인 설정으로, 백엔드는 꺼 둔 채)
// 오브젝트 키는 파일 이름 그대로라 stored_url("/files/<이름>")이 그대로 맞는다. 이미 버킷에 있는 파일은 건너뛰고, 끝나면 앱을 종료한다.
@Component
@ConditionalOnProperty(prefix = "file", name = "migrate-uploads-to-s3", havingValue = "true")
public class UploadsToS3Migration implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(UploadsToS3Migration.class);

    private final S3FileStorageService s3;
    private final Path uploadDir;
    private final ConfigurableApplicationContext context;

    public UploadsToS3Migration(S3FileStorageService s3, @Value("${file.upload-dir}") String uploadDir, ConfigurableApplicationContext context) {
        this.s3 = s3;
        this.uploadDir = Paths.get(uploadDir).toAbsolutePath().normalize();
        this.context = context;
    }

    @Override
    public void run(ApplicationArguments args) throws IOException {
        int uploaded = 0;
        int skipped = 0;
        if (Files.isDirectory(uploadDir)) {
            try (Stream<Path> files = Files.list(uploadDir)) {
                for (Path file : files.filter(Files::isRegularFile).toList()) {
                    if (s3.uploadIfAbsent(file)) {
                        uploaded++;
                        log.info("올림: {}", file.getFileName());
                    } else {
                        skipped++;
                    }
                }
            }
        } else {
            log.info("업로드 폴더가 없습니다: {}", uploadDir);
        }
        log.info("uploads → 버킷 이동 끝: 올림 {}개, 이미 있어 건너뜀 {}개 ({})", uploaded, skipped, uploadDir);
        // 일회성 작업이라 서버를 띄우지 않고 끝낸다
        System.exit(SpringApplication.exit(context, () -> 0));
    }
}
