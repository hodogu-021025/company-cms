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
    void 점심시간과_겹치는_만큼은_근무에서_빠진다() {
        // 09:00~18:00 이면 12:00~13:00 한 시간이 빠진다
        assertEquals(60, AttendanceRules.lunchBreakMinutes(MONDAY, MONDAY.atTime(9, 0), MONDAY.atTime(18, 0)));
        // 점심 전에 퇴근하면 빠지는 시간이 없다
        assertEquals(0, AttendanceRules.lunchBreakMinutes(MONDAY, MONDAY.atTime(9, 0), MONDAY.atTime(11, 30)));
        // 점심 도중에 출근하면 겹치는 만큼만
        assertEquals(30, AttendanceRules.lunchBreakMinutes(MONDAY, MONDAY.atTime(12, 30), MONDAY.atTime(15, 0)));
        // 점심 뒤 구간은 그대로
        assertEquals(0, AttendanceRules.lunchBreakMinutes(MONDAY, MONDAY.atTime(14, 0), MONDAY.atTime(18, 0)));
    }

    @Test
    void 근무_종료_시각은_그날_18시다() {
        // 자동 퇴근 처리와 화면이 같은 값을 쓴다
        assertEquals(MONDAY.atTime(18, 0), AttendanceRules.workEndOf(MONDAY));
    }

    @Test
    void 자정을_넘긴_퇴근은_조퇴가_아니다() {
        // 근무일의 18:00 전인지로 따지므로, 다음 날 새벽 01:00 퇴근은 조퇴가 아니다
        assertFalse(AttendanceRules.isEarlyLeave(MONDAY, MONDAY.plusDays(1).atTime(1, 0)));
        assertTrue(AttendanceRules.isEarlyLeave(MONDAY, MONDAY.atTime(17, 0)));
        assertFalse(AttendanceRules.isEarlyLeave(MONDAY, MONDAY.atTime(18, 0)));
    }

    @Test
    void 공휴일은_근무일이_아니라_지각_조퇴를_판정하지_않는다() {
        LocalDate chuseok = LocalDate.of(2026, 9, 25); // 금요일이지만 공휴일
        assertFalse(AttendanceRules.isWorkday(chuseok));
        assertFalse(AttendanceRules.isLate(chuseok, LocalTime.of(11, 0)));
        assertFalse(AttendanceRules.isEarlyLeave(chuseok, LocalTime.of(15, 0)));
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
