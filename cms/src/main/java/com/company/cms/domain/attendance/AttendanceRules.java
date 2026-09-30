package com.company.cms.domain.attendance;

import com.company.cms.domain.holiday.Holidays;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

// 출퇴근 판정 규칙. 1단계에서는 고정값이고, 관리자 설정 단계에서 DB 값으로 옮길 수 있게 한곳에 모아 둔다.
//  - 근무시간 09:00 ~ 18:00, 지각 허용 10분
//  - 출근이 09:10 을 넘으면 지각(09:10:00 까지는 정상), 퇴근이 18:00 전이면 조퇴
//  - 주말(토·일)과 공휴일은 판정하지 않는다 (기록은 남길 수 있지만 지각·조퇴로 잡지 않는다)
//  - 공휴일 표는 Holidays 한 곳에 있고, 휴가 일수 계산(LeaveRules)과 달력 화면도 같은 표를 본다
public final class AttendanceRules {

    public static final LocalTime WORK_START = LocalTime.of(9, 0);
    public static final LocalTime WORK_END = LocalTime.of(18, 0);
    public static final int LATE_ALLOWANCE_MINUTES = 10;
    // 점심시간. 근무 시간에서 뺀다
    public static final LocalTime LUNCH_START = LocalTime.of(12, 0);
    public static final LocalTime LUNCH_END = LocalTime.of(13, 0);

    private AttendanceRules() {
    }

    public static boolean isWorkday(LocalDate date) {
        DayOfWeek day = date.getDayOfWeek();
        return day != DayOfWeek.SATURDAY && day != DayOfWeek.SUNDAY && !Holidays.isHoliday(date);
    }

    public static boolean isLate(LocalDate date, LocalTime clockIn) {
        return isWorkday(date) && clockIn.isAfter(WORK_START.plusMinutes(LATE_ALLOWANCE_MINUTES));
    }

    public static boolean isEarlyLeave(LocalDate date, LocalTime clockOut) {
        return isWorkday(date) && clockOut.isBefore(WORK_END);
    }

    // 승인된 반차가 있는 날: 오전 반차면 출근 기준이 13:00(+지각 허용 10분), 오후 반차면 퇴근 기준이 12:00
    public static boolean isLate(LocalDate date, LocalTime clockIn, com.company.cms.domain.leave.entity.LeaveType halfDay) {
        if (halfDay == com.company.cms.domain.leave.entity.LeaveType.HALF_AM) {
            return isWorkday(date) && clockIn.isAfter(LUNCH_END.plusMinutes(LATE_ALLOWANCE_MINUTES));
        }
        return isLate(date, clockIn);
    }

    public static boolean isEarlyLeave(LocalDate workDate, LocalDateTime clockOut, com.company.cms.domain.leave.entity.LeaveType halfDay) {
        if (halfDay == com.company.cms.domain.leave.entity.LeaveType.HALF_PM) {
            return isWorkday(workDate) && clockOut.isBefore(workDate.atTime(LUNCH_START));
        }
        return isEarlyLeave(workDate, clockOut);
    }

    // 퇴근이 다음 날로 넘어갈 수 있으므로 날짜까지 함께 본다 (자정을 넘긴 퇴근은 조퇴가 아니다)
    public static boolean isEarlyLeave(LocalDate workDate, LocalDateTime clockOut) {
        return isWorkday(workDate) && clockOut.isBefore(workDate.atTime(WORK_END));
    }

    // 근무일의 근무 종료(18:00) 뒤인지. 이때는 출근을 받지 않고, 더 일할 사람은 초과 근무로 기록한다.
    // 주말·공휴일은 근무 시간 규칙이 없으므로 언제든 출근할 수 있다
    public static boolean isAfterWorkEnd(LocalDate date, LocalTime time) {
        return isWorkday(date) && !time.isBefore(WORK_END);
    }

    // 근무일의 점심시간(12:00 이상 13:00 미만)인지. 이때는 출근을 받지 않는다 (화면도 버튼을 막는다).
    // 주말·공휴일은 근무 시간 규칙이 없으므로 해당하지 않는다
    public static boolean isLunchTime(LocalDate date, LocalTime time) {
        return isWorkday(date) && !time.isBefore(LUNCH_START) && time.isBefore(LUNCH_END);
    }

    // 그 달의 결근 일수: 입사일(계정 생성일)부터 어제까지의 근무일 중 출근 기록도 승인된 휴가도 없는 날.
    // 오늘은 아직 출근할 수 있으므로 세지 않는다. excused 는 기록이 있거나 휴가인 날짜
    public static int countAbsentDays(java.time.YearMonth month, LocalDate joinedOn, LocalDate today, java.util.Set<LocalDate> excused) {
        LocalDate from = joinedOn.isAfter(month.atDay(1)) ? joinedOn : month.atDay(1);
        LocalDate yesterday = today.minusDays(1);
        LocalDate to = yesterday.isBefore(month.atEndOfMonth()) ? yesterday : month.atEndOfMonth();
        int absent = 0;
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            if (isWorkday(d) && !excused.contains(d)) absent++;
        }
        return absent;
    }

    // 근무 종료 시각(그날 18:00). 자동 퇴근 처리와 화면 표시가 같은 값을 쓴다
    public static LocalDateTime workEndOf(LocalDate date) {
        return date.atTime(WORK_END);
    }

    // from~to 가 그날 점심시간(12:00~13:00)과 겹치는 시간. 근무 시간에서 이만큼 뺀다
    public static Duration lunchBreak(LocalDate workDate, LocalDateTime from, LocalDateTime to) {
        if (from == null || to == null || !to.isAfter(from)) return Duration.ZERO;
        LocalDateTime lunchFrom = workDate.atTime(LUNCH_START);
        LocalDateTime lunchTo = workDate.atTime(LUNCH_END);
        LocalDateTime overlapStart = from.isAfter(lunchFrom) ? from : lunchFrom;
        LocalDateTime overlapEnd = to.isBefore(lunchTo) ? to : lunchTo;
        return overlapEnd.isAfter(overlapStart) ? Duration.between(overlapStart, overlapEnd) : Duration.ZERO;
    }

    public static long lunchBreakMinutes(LocalDate workDate, LocalDateTime from, LocalDateTime to) {
        return lunchBreak(workDate, from, to).toMinutes();
    }
}
