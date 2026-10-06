package com.company.cms.common.tx;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

// 트랜잭션이 끝난 뒤에 할 일 (메일 보내기, 저장소 파일 지우기처럼 되돌릴 수 없는 일).
// 트랜잭션 밖에서 부르면 afterCommit 은 바로 하고, afterRollback 은 할 일이 없다
public final class AfterTransaction {

    private AfterTransaction() {
    }

    // 커밋된 뒤에만 한다 (되돌려진 작업 때문에 메일이 나가거나 파일이 지워지지 않게)
    public static void afterCommit(Runnable task) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            task.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                task.run();
            }
        });
    }

    // 되돌려졌을 때만 한다 (먼저 올려 둔 파일을 치울 때)
    public static void afterRollback(Runnable task) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_ROLLED_BACK) task.run();
            }
        });
    }
}
