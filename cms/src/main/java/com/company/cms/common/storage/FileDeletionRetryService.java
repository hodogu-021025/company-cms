package com.company.cms.common.storage;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;

// 저장소에서 파일을 지운다. 실패하면(저장소 일시 오류 등) 위치를 적어 두고 매일 새벽 다시 지운다 (BatchJobs).
// 파일을 지우는 때는 보통 그 파일을 가리키던 기록이 이미 지워진 뒤라, 여기서 놓치면 아무도 모르는 파일이 영영 남았다.
// 커밋 뒤(afterCommit)에도 부르므로 적어 두는 일은 늘 새 트랜잭션으로 한다
@Service
public class FileDeletionRetryService {

    private static final Logger log = LoggerFactory.getLogger(FileDeletionRetryService.class);
    // 이만큼 실패하면(한 달쯤) 포기하고 로그만 남긴다
    static final int MAX_ATTEMPTS = 30;

    private final FileStorageService storage;
    private final FileDeletionRetryRepository repository;
    private final TransactionTemplate newTransaction;

    public FileDeletionRetryService(FileStorageService storage, FileDeletionRetryRepository repository, PlatformTransactionManager transactionManager) {
        this.storage = storage;
        this.repository = repository;
        this.newTransaction = new TransactionTemplate(transactionManager);
        this.newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    // 지운다. 실패하면 다시 지울 목록에 적어 둔다 (예외는 던지지 않는다)
    public void deleteOrRetryLater(String storedUrl) {
        if (storedUrl == null) return;
        try {
            storage.delete(storedUrl);
        } catch (RuntimeException e) {
            log.warn("파일을 지우지 못해 나중에 다시 지웁니다: {}", storedUrl, e);
            try {
                newTransaction.executeWithoutResult(status -> {
                    if (repository.findByStoredUrl(storedUrl).isEmpty()) repository.save(new FileDeletionRetry(storedUrl));
                });
            } catch (RuntimeException recordFailure) {
                log.error("지우지 못한 파일을 적어 두지도 못했습니다: {}", storedUrl, recordFailure);
            }
        }
    }

    // 매일 새벽: 적어 둔 파일을 다시 지운다. 지워지면 목록에서 빼고, 너무 여러 번 실패하면 포기한다. 지운 수를 돌려준다
    public int retryAll() {
        List<FileDeletionRetry> pending = repository.findAll();
        int deleted = 0;
        for (FileDeletionRetry retry : pending) {
            boolean ok;
            try {
                storage.delete(retry.getStoredUrl());
                ok = true;
            } catch (RuntimeException e) {
                ok = false;
            }
            boolean done = ok;
            newTransaction.executeWithoutResult(status -> repository.findById(retry.getId()).ifPresent(row -> {
                if (done) {
                    repository.delete(row);
                } else if (row.getAttempts() + 1 >= MAX_ATTEMPTS) {
                    log.error("파일을 {}번 지우지 못해 포기합니다. 저장소에서 직접 지워주세요: {}", MAX_ATTEMPTS, row.getStoredUrl());
                    repository.delete(row);
                } else {
                    row.failedAgain();
                }
            }));
            if (ok) deleted++;
        }
        if (deleted > 0) log.info("지우지 못했던 파일 {}개를 지웠습니다.", deleted);
        return deleted;
    }
}
