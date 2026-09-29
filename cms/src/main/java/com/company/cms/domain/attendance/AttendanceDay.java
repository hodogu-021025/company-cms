package com.company.cms.domain.attendance;

import com.company.cms.domain.attendance.entity.AttendanceStatus;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;

// 하루 근태 기록을 읽는 쪽이 보는 모양. 엔티티(AttendanceRecord)와, 팀 근태가 엔티티 없이 필요한 열만 읽는
// 행(TeamRecordRow)이 함께 따른다. 근무 분·초과 근무 분 계산을 한곳에 두어 두 쪽의 월 요약이 늘 같게 한다
public interface AttendanceDay {

    LocalDate getWorkDate();

    LocalDateTime getClockIn();

    LocalDateTime getClockOut();

    LocalDateTime getOvertimeStart();

    LocalDateTime getOvertimeEnd();

    AttendanceStatus getStatus();

    // 근무 종료 뒤 출근 없이 초과 근무만 한 날 (출퇴근 시각을 보여 주지 않고, 출근일로 세지 않는다)
    boolean isOvertimeOnly();

    default boolean isClockedOut() {
        return getClockOut() != null;
    }

    default boolean isOvertimeRunning() {
        return getOvertimeStart() != null && getOvertimeEnd() == null;
    }

    // 출근부터 퇴근까지의 분에서 점심시간(12:00~13:00)을 뺀 값. 아직 퇴근 전이면 null
    default Long workedMinutes() {
        if (getClockOut() == null) return null;
        long total = Duration.between(getClockIn(), getClockOut()).toMinutes();
        return Math.max(0, total - AttendanceRules.lunchBreakMinutes(getWorkDate(), getClockIn(), getClockOut()));
    }

    // 초과 근무 분. 버튼으로 시작해 끝낸 구간만 센다 (진행 중이면 아직 0)
    default long overtimeMinutes() {
        if (getOvertimeStart() == null || getOvertimeEnd() == null) return 0;
        return Math.max(0, Duration.between(getOvertimeStart(), getOvertimeEnd()).toMinutes());
    }

}
