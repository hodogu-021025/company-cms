package com.company.cms.domain.stream.service;

import com.company.cms.domain.stream.event.IntranetStreamEvent;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.RejectedExecutionHandler;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

// 인트라넷 실시간 신호 전송 (docs/sse-migration.md D5).
// 트랜잭션이 커밋된 뒤에만 보낸다. 커밋 전에 보내면 받는 쪽이 아직 저장되지 않은 데이터를 다시 읽는다. 롤백되면 보내지 않는다.
// 트랜잭션 밖에서 발행된 신호(fallbackExecution)는 바로 보낸다.
// 전송이 실패해도 이미 저장된 작업이 오류로 보이지 않도록 로그만 남긴다 (신호는 부가 기능이고, 화면은 대비 폴링으로 따라온다).
//
// 보내는 일은 요청 스레드가 아니라 전용 스레드들이 한다. 공지처럼 전원에게 가는 신호는 연결 수만큼 쓰기가 일어나는데,
// 그대로 두면 글을 쓴 사람의 요청이 그 쓰기가 다 끝날 때까지 기다린다.
// 스레드는 여러 개이고, 받는 사람의 번호로 스레드를 정한다. 같은 사람의 신호는 늘 같은 스레드로 가므로 순서가 지켜지고
// (보낸 직후의 읽음 신호가 메시지 신호를 앞지르지 않는다), 응답을 읽지 못하는 연결 하나가 쓰기를 붙잡아도
// 그 스레드에 배정된 사람들만 늦어진다. 대기열이 가득 차면 부른 쪽이 직접 보내 신호를 버리지 않는다.
@Component
public class IntranetStreamPublisher {

    private static final Logger log = LoggerFactory.getLogger(IntranetStreamPublisher.class);
    // 스레드마다 밀린 신호를 담아 두는 한도. 넘으면 부른 쪽(요청 스레드)이 직접 보낸다
    private static final int QUEUE_CAPACITY = 1000;
    // 서버가 내려갈 때 남은 신호를 내보낼 시간
    private static final long DRAIN_SECONDS = 2;

    private final IntranetStreamRegistry streamRegistry;
    private final List<Executor> shards;
    private final List<ExecutorService> owned;
    private final CallerRunsWithWarning overflow;

    @Autowired
    public IntranetStreamPublisher(IntranetStreamRegistry streamRegistry,
                                   @Value("${intranet.stream.sender-threads:4}") int senderThreads) {
        this.streamRegistry = streamRegistry;
        CallerRunsWithWarning overflow = new CallerRunsWithWarning();
        List<ExecutorService> executors = new ArrayList<>();
        for (int i = 0; i < Math.max(1, senderThreads); i++) {
            String name = "intranet-stream-send-" + i;
            executors.add(new ThreadPoolExecutor(
                    1, 1, 0L, TimeUnit.MILLISECONDS,
                    new LinkedBlockingQueue<>(QUEUE_CAPACITY),
                    runnable -> {
                        Thread thread = new Thread(runnable, name);
                        thread.setDaemon(true);
                        return thread;
                    },
                    overflow));
        }
        this.owned = List.copyOf(executors);
        this.shards = List.copyOf(executors);
        this.overflow = overflow;
        // 현황 로그에 전송 대기열 상태를 함께 적는다
        streamRegistry.attachSenderStatus(this::status);
    }

    // 현황 로그용 한 토막: 스레드별 대기 중인 신호 수와, 대기열이 차서 요청 스레드가 직접 보낸 누적 횟수
    String status() {
        StringBuilder queued = new StringBuilder();
        for (ExecutorService executor : owned) {
            if (queued.length() > 0) queued.append('/');
            queued.append(((ThreadPoolExecutor) executor).getQueue().size());
        }
        return "전송 대기 " + (queued.length() == 0 ? "0" : queued) + "건, 밀림 누적 " + overflow.total() + "회";
    }

    // 테스트에서 바로 실행하는 실행기나 기록용 실행기를 넣을 수 있게 둔다 (목록 순서가 곧 스레드 번호)
    IntranetStreamPublisher(IntranetStreamRegistry streamRegistry, List<? extends Executor> shards) {
        this.streamRegistry = streamRegistry;
        this.shards = List.copyOf(shards);
        this.owned = List.of();
        this.overflow = new CallerRunsWithWarning();
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void publish(IntranetStreamEvent event) {
        // 전원 대상이면 지금 연결된 사람에게만 보내면 된다 (연결 없는 사람에게는 쓸 곳이 없다)
        Collection<Long> recipients = event.allStaff() ? streamRegistry.connectedUserIds() : event.recipientIds();
        if (recipients.isEmpty()) return;
        String eventName = event.type().wire();
        String data = event.data();
        for (Long userId : recipients) {
            shardFor(userId).execute(() -> sendTo(userId, eventName, data, event));
        }
    }

    // 받는 사람의 번호로 스레드를 정한다. 같은 사람은 늘 같은 스레드다
    Executor shardFor(Long userId) {
        return shards.get(Math.floorMod(userId, shards.size()));
    }

    int shardCount() {
        return shards.size();
    }

    private void sendTo(Long userId, String eventName, String data, IntranetStreamEvent event) {
        try {
            streamRegistry.sendToUsers(List.of(userId), eventName, data);
        } catch (RuntimeException e) {
            log.warn("인트라넷 실시간 신호를 보내지 못했습니다: userId={}, {}", userId, event, e);
        }
    }

    // 대기열이 가득 차면 부른 쪽(요청 스레드)이 직접 보낸다. 신호를 버리지 않는 대신 그 요청이 느려지므로,
    // 이 상황이 시작됐다는 것을 로그로 남긴다. 매번 남기면 밀리는 동안 로그까지 쏟아지니 1분에 한 줄로 줄인다
    static final class CallerRunsWithWarning implements RejectedExecutionHandler {

        private static final long LOG_EVERY_MS = 60_000;

        private final AtomicLong total = new AtomicLong();
        private volatile long lastLoggedAt;

        @Override
        public void rejectedExecution(Runnable task, ThreadPoolExecutor executor) {
            long count = total.incrementAndGet();
            long now = System.currentTimeMillis();
            if (now - lastLoggedAt >= LOG_EVERY_MS) {
                lastLoggedAt = now;
                log.warn("인트라넷 실시간 신호 전송이 밀려 요청 스레드가 직접 보냅니다 (누적 {}건). "
                        + "연결이 늘었거나 느린 클라이언트가 있는지 확인하세요.", count);
            }
            // 종료 중이면 보내지 않는다 (CallerRunsPolicy 와 같은 판단)
            if (!executor.isShutdown()) task.run();
        }

        long total() {
            return total.get();
        }
    }

    // 남은 신호를 잠깐 기다렸다가 스레드를 정리한다. 이때 못 나간 신호는 브라우저가 다시 붙으면서 전체를 다시 읽어 메운다
    @PreDestroy
    public void drain() {
        owned.forEach(ExecutorService::shutdown);
        for (ExecutorService executor : owned) {
            try {
                if (!executor.awaitTermination(DRAIN_SECONDS, TimeUnit.SECONDS)) {
                    executor.shutdownNow();
                }
            } catch (InterruptedException e) {
                executor.shutdownNow();
                Thread.currentThread().interrupt();
            }
        }
    }
}
