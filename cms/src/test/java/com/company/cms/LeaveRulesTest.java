package com.company.cms;

import com.company.cms.domain.leave.LeaveRules;
import com.company.cms.domain.leave.entity.LeaveType;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;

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
    void 공휴일은_휴가_일수에서_빠진다() {
        // 2026-09-23(수) ~ 2026-09-28(월): 24~25일은 추석 연휴, 26~27일은 주말이라 23일과 28일만 센다
        assertEquals(2, LeaveRules.countWorkdays(LocalDate.of(2026, 9, 23), LocalDate.of(2026, 9, 28)));
        assertEquals(new BigDecimal("2.0"),
                LeaveRules.daysOf(LeaveType.ANNUAL, LocalDate.of(2026, 9, 23), LocalDate.of(2026, 9, 28)));
        // 공휴일만 신청하면 0일이다
        assertEquals(0, LeaveRules.countWorkdays(LocalDate.of(2026, 9, 25), LocalDate.of(2026, 9, 25)));
    }

    @Test
    void 반차는_0_5일_연차_병가는_평일_수다() {
        assertEquals(new BigDecimal("0.5"), LeaveRules.daysOf(LeaveType.HALF_AM, LocalDate.of(2099, 3, 12), LocalDate.of(2099, 3, 12)));
        assertEquals(new BigDecimal("3.0"), LeaveRules.daysOf(LeaveType.ANNUAL, LocalDate.of(2099, 3, 12), LocalDate.of(2099, 3, 16)));
        assertEquals(new BigDecimal("1.0"), LeaveRules.daysOf(LeaveType.SICK, LocalDate.of(2099, 3, 12), LocalDate.of(2099, 3, 12)));
    }

    @Test
    void 주말_공휴일_반차는_0일이다() {
        // 2099-03-14 토요일, 2026-09-25 추석
        assertEquals(new BigDecimal("0.0"), LeaveRules.daysOf(LeaveType.HALF_AM, LocalDate.of(2099, 3, 14), LocalDate.of(2099, 3, 14)));
        assertEquals(new BigDecimal("0.0"), LeaveRules.daysOf(LeaveType.HALF_PM, LocalDate.of(2026, 9, 25), LocalDate.of(2026, 9, 25)));
    }

    @Test
    void 연말을_걸친_휴가는_해마다_나눠_센다() {
        // 2099-12-30(수)~2100-01-04(월): 2099년 30·31일, 2100년 1·4일
        assertEquals(Map.of(2099, new BigDecimal("2.0"), 2100, new BigDecimal("2.0")),
                LeaveRules.daysByYear(LeaveType.ANNUAL, LocalDate.of(2099, 12, 30), LocalDate.of(2100, 1, 4)));
        assertEquals(new BigDecimal("4.0"), LeaveRules.daysOf(LeaveType.ANNUAL, LocalDate.of(2099, 12, 30), LocalDate.of(2100, 1, 4)));
        // 평일이 없는 해는 넣지 않는다 (2101-12-31 토 ~ 2102-01-02 월 → 2102년 1일만)
        assertEquals(Map.of(2102, new BigDecimal("1.0")),
                LeaveRules.daysByYear(LeaveType.ANNUAL, LocalDate.of(2101, 12, 31), LocalDate.of(2102, 1, 2)));
    }
}
