package com.company.cms;

import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.entity.AttendanceStatus;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AttendanceRulesTest {

    private static final LocalDate MONDAY = LocalDate.of(2026, 9, 14);
    private static final LocalDate SATURDAY = LocalDate.of(2026, 9, 12);

    @Test
    void 평일_9시_10분을_넘긴_출근은_지각이고_18시_전_퇴근은_조퇴다() {
        assertFalse(AttendanceRules.isLate(MONDAY, LocalTime.of(9, 0)));
        assertFalse(AttendanceRules.isLate(MONDAY, LocalTime.of(9, 10)));
        assertTrue(AttendanceRules.isLate(MONDAY, LocalTime.of(9, 10, 1)));
        assertTrue(AttendanceRules.isEarlyLeave(MONDAY, LocalTime.of(17, 59)));
        assertFalse(AttendanceRules.isEarlyLeave(MONDAY, LocalTime.of(18, 0)));
    }

    @Test
    void 주말은_지각_조퇴를_판정하지_않는다() {
        assertFalse(AttendanceRules.isWorkday(SATURDAY));
        assertFalse(AttendanceRules.isLate(SATURDAY, LocalTime.of(13, 0)));
        assertFalse(AttendanceRules.isEarlyLeave(SATURDAY, LocalTime.of(14, 0)));
    }

    @Test
    void 지각과_조퇴는_합쳐진다() {
        assertEquals(AttendanceStatus.NORMAL, AttendanceStatus.of(false, false));
        assertEquals(AttendanceStatus.LATE, AttendanceStatus.of(true, false));
        assertEquals(AttendanceStatus.EARLY_LEAVE, AttendanceStatus.of(false, true));
        assertEquals(AttendanceStatus.LATE_EARLY_LEAVE, AttendanceStatus.of(true, true));
        assertTrue(AttendanceStatus.LATE_EARLY_LEAVE.isLate());
        assertTrue(AttendanceStatus.LATE_EARLY_LEAVE.isEarlyLeave());
    }
}
