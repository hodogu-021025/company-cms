package com.company.cms;

import com.company.cms.domain.leave.LeaveRules;
import com.company.cms.domain.leave.entity.LeaveType;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;

class LeaveRulesTest {

    @Test
    void 평일만_센다_주말이_끼어도_건너뛴다() {
        // 2099-03-12(목) ~ 2099-03-16(월): 목·금·월 = 3일
        assertEquals(3, LeaveRules.countWorkdays(LocalDate.of(2099, 3, 12), LocalDate.of(2099, 3, 16)));
        // 토~일만: 0
        assertEquals(0, LeaveRules.countWorkdays(LocalDate.of(2099, 3, 14), LocalDate.of(2099, 3, 15)));
    }

    @Test
    void 반차는_0_5일_연차_병가는_평일_수다() {
        assertEquals(new BigDecimal("0.5"), LeaveRules.daysOf(LeaveType.HALF_AM, LocalDate.of(2099, 3, 12), LocalDate.of(2099, 3, 12)));
        assertEquals(new BigDecimal("3.0"), LeaveRules.daysOf(LeaveType.ANNUAL, LocalDate.of(2099, 3, 12), LocalDate.of(2099, 3, 16)));
        assertEquals(new BigDecimal("1.0"), LeaveRules.daysOf(LeaveType.SICK, LocalDate.of(2099, 3, 12), LocalDate.of(2099, 3, 12)));
    }
}
