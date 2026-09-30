package com.company.cms;

import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.dto.TeamRecordRow;
import com.company.cms.domain.attendance.entity.AttendanceStatus;
import com.company.cms.domain.leave.entity.LeaveType;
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

    // 승인된 반차가 있는 날은 기준이 바뀐다: 오전 반차면 13:10 까지 출근해도 지각이 아니고, 오후 반차면 12:00 부터 퇴근해도 조퇴가 아니다
    @Test
    void 반차가_있는_날은_지각_조퇴_기준이_반나절만큼_옮겨진다() {
        assertFalse(AttendanceRules.isLate(MONDAY, LocalTime.of(13, 10), LeaveType.HALF_AM));
        assertTrue(AttendanceRules.isLate(MONDAY, LocalTime.of(13, 11), LeaveType.HALF_AM));
        assertTrue(AttendanceRules.isLate(MONDAY, LocalTime.of(9, 30), null));
        // 오후 반차는 출근 기준을 바꾸지 않는다
        assertTrue(AttendanceRules.isLate(MONDAY, LocalTime.of(9, 30), LeaveType.HALF_PM));

        assertFalse(AttendanceRules.isEarlyLeave(MONDAY, MONDAY.atTime(12, 0), LeaveType.HALF_PM));
        assertTrue(AttendanceRules.isEarlyLeave(MONDAY, MONDAY.atTime(11, 59), LeaveType.HALF_PM));
        assertTrue(AttendanceRules.isEarlyLeave(MONDAY, MONDAY.atTime(12, 0), null));
        // 오전 반차는 퇴근 기준을 바꾸지 않는다
        assertTrue(AttendanceRules.isEarlyLeave(MONDAY, MONDAY.atTime(17, 0), LeaveType.HALF_AM));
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
    void 근무_시간은_초_단위로_점심시간을_뺀_뒤_분으로_내린다() {
        // 11:17:22 출근, 12:30:50 퇴근: 73분 28초 - 점심 30분 50초 = 42분 38초 → 42분
        // (따로 분으로 내린 뒤 빼면 73 - 30 = 43분이 되어, 점심시간에 근무가 1분 늘어난 것처럼 보였다)
        TeamRecordRow row = new TeamRecordRow(1L, MONDAY, MONDAY.atTime(11, 17, 22), MONDAY.atTime(12, 30, 50), null, null, null, null);
        assertEquals(42L, row.workedMinutes());
        // 점심 전후로 온종일: 09:00:30 ~ 18:00:10 → 8시간 59분 40초 - 1시간 = 7시간 59분 40초 → 479분
        TeamRecordRow day = new TeamRecordRow(1L, MONDAY, MONDAY.atTime(9, 0, 30), MONDAY.atTime(18, 0, 10), null, null, null, null);
        assertEquals(479L, day.workedMinutes());
    }

    @Test
    void 근무일_점심시간은_12시부터_13시_전까지이고_주말은_해당하지_않는다() {
        assertFalse(AttendanceRules.isLunchTime(MONDAY, LocalTime.of(11, 59)));
        assertTrue(AttendanceRules.isLunchTime(MONDAY, LocalTime.of(12, 0)));
        assertTrue(AttendanceRules.isLunchTime(MONDAY, LocalTime.of(12, 59)));
        assertFalse(AttendanceRules.isLunchTime(MONDAY, LocalTime.of(13, 0)));
        assertFalse(AttendanceRules.isLunchTime(SATURDAY, LocalTime.of(12, 30)));
    }

    @Test
    void 결근은_입사일부터_어제까지의_근무일_중_기록도_휴가도_없는_날이다() {
        java.time.YearMonth september = java.time.YearMonth.of(2026, 9);
        // 9/10(목) 입사, 오늘 9/18(금): 9/10·11·14·15·16·17 여섯 근무일. 9/11 은 출근, 9/15 는 휴가
        java.util.Set<LocalDate> excused = java.util.Set.of(LocalDate.of(2026, 9, 11), LocalDate.of(2026, 9, 15));
        assertEquals(4, AttendanceRules.countAbsentDays(september, LocalDate.of(2026, 9, 10), LocalDate.of(2026, 9, 18), excused));
        // 입사 전 날짜는 세지 않는다 (9/1 입사면 9/1~9/17 의 13 근무일)
        assertEquals(13, AttendanceRules.countAbsentDays(september, LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 18), java.util.Set.of()));
        // 오늘 입사했거나, 아직 오지 않은 달, 입사 전 달은 0
        assertEquals(0, AttendanceRules.countAbsentDays(september, LocalDate.of(2026, 9, 18), LocalDate.of(2026, 9, 18), java.util.Set.of()));
        assertEquals(0, AttendanceRules.countAbsentDays(java.time.YearMonth.of(2026, 10), LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 18), java.util.Set.of()));
        assertEquals(0, AttendanceRules.countAbsentDays(java.time.YearMonth.of(2026, 8), LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 18), java.util.Set.of()));
        // 지난달 전체: 8월 평일 21일 중 대체공휴일(8/17)을 뺀 20 근무일. 공휴일은 결근이 아니다
        assertEquals(20, AttendanceRules.countAbsentDays(java.time.YearMonth.of(2026, 8), LocalDate.of(2026, 1, 1), LocalDate.of(2026, 9, 18), java.util.Set.of()));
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
