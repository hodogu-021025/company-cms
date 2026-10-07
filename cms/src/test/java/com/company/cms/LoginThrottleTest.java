package com.company.cms;

import com.company.cms.domain.user.service.LoginThrottle;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

class LoginThrottleTest {

    // 테스트에서 시간을 옮길 수 있는 시계
    private static final class MovableClock extends Clock {
        private Instant now = Instant.parse("2026-09-30T00:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return ZoneId.of("UTC");
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private final MovableClock clock = new MovableClock();
    private final LoginThrottle throttle = new LoginThrottle(clock);

    private void failTimes(String username, String ip, int times) {
        for (int i = 0; i < times; i++) throttle.recordFailure(username, ip);
    }

    @Test
    void 계정과_IP_단위로_5번_틀리면_막고_되풀이하면_막는_시간이_늘어난다() {
        failTimes("kim", "1.1.1.1", 4);
        assertNull(throttle.blockedFor("kim", "1.1.1.1"));
        assertEquals(0, throttle.recordFailure("kim", "1.1.1.1"));
        assertEquals(Duration.ofMinutes(15), throttle.blockedFor("kim", "1.1.1.1"));
        // 다른 IP 와 다른 계정은 그대로 (대소문자는 같은 계정으로 본다)
        assertNull(throttle.blockedFor("kim", "2.2.2.2"));
        assertNull(throttle.blockedFor("lee", "1.1.1.1"));
        assertNotNull(throttle.blockedFor("KIM", "1.1.1.1"));

        clock.advance(Duration.ofMinutes(15));
        assertNull(throttle.blockedFor("kim", "1.1.1.1"));
        failTimes("kim", "1.1.1.1", 5);
        assertEquals(Duration.ofMinutes(30), throttle.blockedFor("kim", "1.1.1.1"));
    }

    @Test
    void 맞히면_실패를_지우고_비밀번호를_재설정하면_모든_IP의_막힘을_푼다() {
        failTimes("kim", "1.1.1.1", 4);
        throttle.recordSuccess("kim", "1.1.1.1");
        assertEquals(1, throttle.recordFailure("kim", "1.1.1.1"));

        failTimes("park", "1.1.1.1", 5);
        failTimes("park", "3.3.3.3", 5);
        throttle.clearAccount("Park");
        assertNull(throttle.blockedFor("park", "1.1.1.1"));
        assertNull(throttle.blockedFor("park", "3.3.3.3"));
    }

    @Test
    void 한_IP가_여러_계정에_걸쳐_많이_틀리면_그_IP의_로그인을_막는다() {
        // 계정마다 4번씩(계정별 한도 아래) 돌려 봐도 IP 합계 30번이면 막힌다
        for (int account = 0; account < 7; account++) failTimes("user" + account, "9.9.9.9", 4);
        assertNull(throttle.blockedFor("anyone", "9.9.9.9"));
        failTimes("user7", "9.9.9.9", 2);
        assertNotNull(throttle.blockedFor("anyone", "9.9.9.9"));
        assertNull(throttle.blockedFor("anyone", "8.8.8.8"));
    }

    // IP 를 바꿔 가며 한 계정을 두드려도 한 시간에 50번이면 그 계정의 로그인을 15분 막는다.
    // 그 계정으로 로그인에 성공한 적이 있는 IP(주인)는 막지 않는다
    @Test
    void IP를_바꿔_가며_한_계정을_많이_틀리면_처음_보는_IP에서는_그_계정을_막는다() {
        throttle.recordSuccess("choi", "7.7.7.7");
        for (int i = 0; i < 49; i++) throttle.recordFailure("choi", "10.0.0." + i);
        assertNull(throttle.blockedFor("choi", "6.6.6.6"));
        assertEquals(0, throttle.recordFailure("choi", "10.0.1.1"));

        assertEquals(Duration.ofMinutes(15), throttle.blockedFor("choi", "6.6.6.6"));
        assertNull(throttle.blockedFor("choi", "7.7.7.7"), "로그인에 성공했던 IP 는 막지 않는다");
        assertNull(throttle.blockedFor("other", "6.6.6.6"), "다른 계정은 그대로");
        clock.advance(Duration.ofMinutes(15));
        assertNull(throttle.blockedFor("choi", "6.6.6.6"));
    }

    // 로그인된 화면에서 현재 비밀번호 다시 확인: 사용자마다 5번 틀리면 15분 동안 맞는 비밀번호로도 막힌다
    @Test
    void 현재_비밀번호_다시_확인은_5번_틀리면_15분_막힌다() {
        for (int i = 0; i < 4; i++) assertEquals(false, throttle.recheckPassword(1L, () -> false));
        // 맞히면 횟수를 지운다
        assertEquals(true, throttle.recheckPassword(1L, () -> true));
        for (int i = 0; i < 5; i++) throttle.recheckPassword(1L, () -> false);

        org.junit.jupiter.api.Assertions.assertThrows(com.company.cms.common.exception.TooManyRequestsException.class,
                () -> throttle.recheckPassword(1L, () -> true));
        assertEquals(true, throttle.recheckPassword(2L, () -> true), "다른 사용자는 그대로");
        clock.advance(Duration.ofMinutes(15));
        assertEquals(true, throttle.recheckPassword(1L, () -> true));
    }
}
