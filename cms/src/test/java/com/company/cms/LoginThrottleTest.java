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
}
