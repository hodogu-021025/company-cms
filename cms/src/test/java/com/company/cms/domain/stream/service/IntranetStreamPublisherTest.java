package com.company.cms.domain.stream.service;

import com.company.cms.domain.stream.event.IntranetStreamEvent;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Executor;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertSame;

// 신호 형식과 보낼 곳 (docs/sse-migration.md 4절). 커밋 뒤 전송은 IntranetStreamSignalTest 가 실제 연결로 확인한다.
// Mockito 대신 보낸 내용을 기록하는 가짜 연결 관리를 쓴다 (이 환경에서 Mockito 인라인 목 생성기가 초기화되지 않는다).
// 신호는 받는 사람마다 따로 보내므로 기록도 사람 단위다. 순서는 정해지지 않아 정렬해서 비교한다
class IntranetStreamPublisherTest {

    private final RecordingRegistry registry = new RecordingRegistry();
    // 보내는 일은 운영에서 전용 스레드들이 맡는다. 여기서는 부른 자리에서 바로 실행한다
    private final IntranetStreamPublisher publisher = new IntranetStreamPublisher(registry, List.of((Executor) Runnable::run));

    @Test
    void 방_변화는_받는_사람마다_따로_roomId_와_함께_간다() {
        publisher.publish(IntranetStreamEvent.chat(List.of(3L, 4L, 3L), 12L));

        assertEquals(List.of(
                "user 3 chat {\"roomId\":12,\"broadcast\":false}",
                "user 4 chat {\"roomId\":12,\"broadcast\":false}"), registry.sentSorted());
    }

    @Test
    void 목록_수준_변화는_roomId_가_null_이다() {
        publisher.publish(IntranetStreamEvent.chat(List.of(3L), null));

        assertEquals(List.of("user 3 chat {\"roomId\":null,\"broadcast\":false}"), registry.sentSorted());
    }

    @Test
    void 공지_방은_지금_연결된_사람마다_흩어_재조회_표시와_함께_간다() {
        registry.connected = Set.of(7L, 8L);

        publisher.publish(IntranetStreamEvent.chatToAllStaff(1L));

        assertEquals(List.of(
                "user 7 chat {\"roomId\":1,\"broadcast\":true}",
                "user 8 chat {\"roomId\":1,\"broadcast\":true}"), registry.sentSorted());
    }

    @Test
    void 알림_카드_신호에는_방_번호가_없다() {
        publisher.publish(IntranetStreamEvent.notifications(List.of(1L, 2L), true));

        assertEquals(List.of(
                "user 1 notifications {\"broadcast\":true}",
                "user 2 notifications {\"broadcast\":true}"), registry.sentSorted());
    }

    @Test
    void 받을_사람이_없으면_보내지_않는다() {
        publisher.publish(IntranetStreamEvent.chat(List.of(), 5L));
        // 전원 대상이어도 연결된 사람이 없으면 보낼 곳이 없다
        publisher.publish(IntranetStreamEvent.chatToAllStaff(1L));

        assertEquals(List.of(), registry.sent);
    }

    @Test
    void 보내는_일은_발행한_스레드를_기다리게_하지_않는다() {
        List<Runnable> queued = new ArrayList<>();
        IntranetStreamPublisher deferred = new IntranetStreamPublisher(registry, List.of((Executor) queued::add));

        deferred.publish(IntranetStreamEvent.chat(List.of(3L, 4L), 1L));

        // 발행은 곧바로 끝나고, 실제 쓰기는 전용 스레드가 사람마다 나중에 한다
        assertEquals(List.of(), registry.sent);
        assertEquals(2, queued.size());
        queued.forEach(Runnable::run);
        assertEquals(List.of(
                "user 3 chat {\"roomId\":1,\"broadcast\":false}",
                "user 4 chat {\"roomId\":1,\"broadcast\":false}"), registry.sentSorted());
    }

    @Test
    void 같은_사람은_늘_같은_스레드로_가고_다른_사람은_나뉜다() {
        List<List<Runnable>> lanes = List.of(new ArrayList<>(), new ArrayList<>(), new ArrayList<>(), new ArrayList<>());
        IntranetStreamPublisher sharded = new IntranetStreamPublisher(registry,
                lanes.stream().map(lane -> (Executor) lane::add).toList());

        // 순서가 지켜져야 하는 같은 사람의 신호 두 건과, 다른 사람의 신호 한 건
        sharded.publish(IntranetStreamEvent.chat(List.of(5L), 1L));
        sharded.publish(IntranetStreamEvent.chat(List.of(5L), null));
        sharded.publish(IntranetStreamEvent.chat(List.of(6L), 1L));

        assertSame(sharded.shardFor(5L), sharded.shardFor(5L));
        assertNotSame(sharded.shardFor(5L), sharded.shardFor(6L));
        // 5번 사람의 두 건은 한 줄에 순서대로 들어 있다
        List<Runnable> laneOf5 = lanes.get(Math.floorMod(5L, 4));
        assertEquals(2, laneOf5.size());
        laneOf5.forEach(Runnable::run);
        assertEquals(List.of(
                "user 5 chat {\"roomId\":1,\"broadcast\":false}",
                "user 5 chat {\"roomId\":null,\"broadcast\":false}"), registry.sent);
    }

    @Test
    void 대기열이_가득_차면_부른_쪽이_직접_보내고_로그로_알린다() {
        IntranetStreamPublisher.CallerRunsWithWarning handler = new IntranetStreamPublisher.CallerRunsWithWarning();
        ThreadPoolExecutor executor = new ThreadPoolExecutor(1, 1, 0L, TimeUnit.MILLISECONDS, new LinkedBlockingQueue<>(1));
        List<String> ran = new ArrayList<>();

        handler.rejectedExecution(() -> ran.add("보냄"), executor);

        assertEquals(List.of("보냄"), ran);
        assertEquals(1, handler.total());

        // 종료 중에는 보내지 않는다. 브라우저는 다시 붙으면서 전체를 다시 읽는다
        executor.shutdown();
        handler.rejectedExecution(() -> ran.add("종료 중"), executor);
        assertEquals(List.of("보냄"), ran);
        assertEquals(2, handler.total());
    }

    @Test
    void 현황_로그용_상태에는_대기_수와_밀림_누적이_들어간다() {
        assertEquals("전송 대기 0건, 밀림 누적 0회", publisher.status());
    }

    @Test
    void 전송이_실패해도_예외를_밖으로_내지_않는다() {
        registry.failOnSend = true;
        registry.connected = Set.of(1L);

        assertDoesNotThrow(() -> publisher.publish(IntranetStreamEvent.chat(List.of(1L), 5L)));
        assertDoesNotThrow(() -> publisher.publish(IntranetStreamEvent.chatToAllStaff(1L)));
    }

    // 실제 연결 없이 보낸 요청만 기록한다 ("user id 이름 데이터")
    static final class RecordingRegistry extends IntranetStreamRegistry {

        final List<String> sent = new ArrayList<>();
        Set<Long> connected = Set.of();
        boolean failOnSend;

        RecordingRegistry() {
            super(Clock.systemUTC(), Duration.ofMinutes(30), 10, Duration.ofSeconds(25), timeout -> {
                throw new UnsupportedOperationException("연결을 만들지 않는다");
            });
        }

        @Override
        public int sendToUsers(Collection<Long> userIds, String eventName, String jsonData) {
            if (failOnSend) throw new IllegalStateException("연결 오류");
            for (Long userId : userIds) sent.add("user " + userId + " " + eventName + " " + jsonData);
            return userIds.size();
        }

        @Override
        public Set<Long> connectedUserIds() {
            return connected;
        }

        List<String> sentSorted() {
            return sent.stream().sorted().toList();
        }
    }
}
