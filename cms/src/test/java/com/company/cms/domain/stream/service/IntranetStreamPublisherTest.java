package com.company.cms.domain.stream.service;

import com.company.cms.domain.stream.event.IntranetStreamEvent;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;

// 신호 형식과 보낼 곳 (docs/sse-migration.md 4절). 커밋 뒤 전송은 IntranetStreamSignalTest 가 실제 연결로 확인한다.
// Mockito 대신 보낸 내용을 기록하는 가짜 연결 관리를 쓴다 (이 환경에서 Mockito 인라인 목 생성기가 초기화되지 않는다)
class IntranetStreamPublisherTest {

    private final RecordingRegistry registry = new RecordingRegistry();
    private final IntranetStreamPublisher publisher = new IntranetStreamPublisher(registry);

    @Test
    void 방_변화는_받는_사람의_연결에_roomId_와_함께_간다() {
        publisher.publish(IntranetStreamEvent.chat(List.of(3L, 4L, 3L), 12L));

        assertEquals(List.of("users " + Set.of(3L, 4L) + " chat {\"roomId\":12,\"broadcast\":false}"), registry.sent);
    }

    @Test
    void 목록_수준_변화는_roomId_가_null_이다() {
        publisher.publish(IntranetStreamEvent.chat(List.of(3L), null));

        assertEquals(List.of("users " + Set.of(3L) + " chat {\"roomId\":null,\"broadcast\":false}"), registry.sent);
    }

    @Test
    void 공지_방은_연결된_전원에게_흩어_재조회_표시와_함께_간다() {
        publisher.publish(IntranetStreamEvent.chatToAllStaff(1L));

        assertEquals(List.of("all chat {\"roomId\":1,\"broadcast\":true}"), registry.sent);
    }

    @Test
    void 알림_카드_신호에는_방_번호가_없다() {
        publisher.publish(IntranetStreamEvent.notifications(List.of(1L, 2L), true));

        assertEquals(List.of("users " + Set.of(1L, 2L) + " notifications {\"broadcast\":true}"), registry.sent);
    }

    @Test
    void 받을_사람이_없으면_보내지_않는다() {
        publisher.publish(IntranetStreamEvent.chat(List.of(), 5L));

        assertEquals(List.of(), registry.sent);
    }

    @Test
    void 전송이_실패해도_예외를_밖으로_내지_않는다() {
        registry.failOnSend = true;

        assertDoesNotThrow(() -> publisher.publish(IntranetStreamEvent.chat(List.of(1L), 5L)));
        assertDoesNotThrow(() -> publisher.publish(IntranetStreamEvent.chatToAllStaff(1L)));
    }

    // 실제 연결 없이 보낸 요청만 기록한다 ("users [ids] 이름 데이터" / "all 이름 데이터")
    static final class RecordingRegistry extends IntranetStreamRegistry {

        final List<String> sent = new ArrayList<>();
        boolean failOnSend;

        RecordingRegistry() {
            super(Clock.systemUTC(), Duration.ofMinutes(30), 10, timeout -> {
                throw new UnsupportedOperationException("연결을 만들지 않는다");
            });
        }

        @Override
        public int sendToUsers(Collection<Long> userIds, String eventName, String jsonData) {
            if (failOnSend) throw new IllegalStateException("연결 오류");
            sent.add("users " + userIds + " " + eventName + " " + jsonData);
            return userIds.size();
        }

        @Override
        public int sendToAll(String eventName, String jsonData) {
            if (failOnSend) throw new IllegalStateException("연결 오류");
            sent.add("all " + eventName + " " + jsonData);
            return 0;
        }
    }
}
