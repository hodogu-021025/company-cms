package com.company.cms.domain.stream.event;

import java.util.Collection;
import java.util.Set;

// 인트라넷 실시간 신호 한 건 (docs/sse-migration.md 4, 5절).
// 데이터를 바꾸는 코드가 트랜잭션 안에서 "누구에게 어떤 신호를" 정해 발행하고, IntranetStreamPublisher 가 커밋 뒤에 보낸다.
// 신호는 내용이 아니라 "바뀌었다"는 알림이다. 받는 화면은 기존 API 로 다시 읽는다.
//  - type       : chat(채팅 배지·목록·열린 방) / notifications(알림 카드)
//  - recipientIds: 받을 사용자. allStaff 면 무시하고 연결된 직원 전원에게 보낸다
//  - roomId     : chat 에서 바뀐 방. null 이면 목록 수준 변화(고정 등)
//  - broadcast  : 여러 사람에게 동시에 가는 신호. 받는 쪽이 0~1초 흩어서 재조회한다
public record IntranetStreamEvent(Type type, Set<Long> recipientIds, boolean allStaff, Long roomId, boolean broadcast) {

    public enum Type {
        CHAT("chat"), NOTIFICATIONS("notifications"),
        // 근태 기록이 바뀜 (출퇴근, 초과 근무, 18:00 자동 퇴근). 받는 화면은 오늘 근태와 월별 표를 다시 읽는다
        ATTENDANCE("attendance");

        private final String wire;

        Type(String wire) {
            this.wire = wire;
        }

        public String wire() {
            return wire;
        }
    }

    public IntranetStreamEvent {
        recipientIds = recipientIds == null ? Set.of() : Set.copyOf(recipientIds);
    }

    // 이 사람들에게 방 변화(roomId 가 null 이면 목록 수준 변화)
    public static IntranetStreamEvent chat(Collection<Long> recipientIds, Long roomId) {
        return new IntranetStreamEvent(Type.CHAT, Set.copyOf(recipientIds), false, roomId, false);
    }

    // 연결된 직원 전원에게 방 변화 (공지 방). 전원 대상이라 흩어 재조회하게 한다
    public static IntranetStreamEvent chatToAllStaff(Long roomId) {
        return new IntranetStreamEvent(Type.CHAT, Set.of(), true, roomId, true);
    }

    // 연결된 직원 전원의 알림 카드 (공지 게시·수정·삭제). 전원 대상이라 흩어 재조회하게 한다
    public static IntranetStreamEvent notificationsToAllStaff() {
        return new IntranetStreamEvent(Type.NOTIFICATIONS, Set.of(), true, null, true);
    }

    public static IntranetStreamEvent notifications(Collection<Long> recipientIds, boolean broadcast) {
        return new IntranetStreamEvent(Type.NOTIFICATIONS, Set.copyOf(recipientIds), false, null, broadcast);
    }

    // 본인 근태 기록이 바뀜. 자동 퇴근처럼 여러 사람이 한꺼번에 바뀌어도 각자 자기 기록만 다시 읽으므로 흩지 않는다
    public static IntranetStreamEvent attendance(Collection<Long> recipientIds) {
        return new IntranetStreamEvent(Type.ATTENDANCE, Set.copyOf(recipientIds), false, null, false);
    }

    // SSE data 줄. 값이 숫자·불리언뿐이라 직접 만든다
    public String data() {
        if (type == Type.CHAT) {
            return "{\"roomId\":" + roomId + ",\"broadcast\":" + broadcast + "}";
        }
        return "{\"broadcast\":" + broadcast + "}";
    }
}
