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

    // 출근부터 퇴근까지에서 점심시간(12:00~13:00)을 뺀 분. 아직 퇴근 전이면 null.
    // 초 단위로 먼저 빼고 한 번만 분으로 내린다 (따로 내리고 빼면 1분씩 어긋났다)
    default Long workedMinutes() {
        if (getClockOut() == null) return null;
        Duration worked = Duration.between(getClockIn(), getClockOut())
                .minus(AttendanceRules.lunchBreak(getWorkDate(), getClockIn(), getClockOut()));
        return Math.max(0, worked.toMinutes());
    }

    // 초과 근무 분. 버튼으로 시작해 끝낸 구간만 센다 (진행 중이면 아직 0)
    default long overtimeMinutes() {
        if (getOvertimeStart() == null || getOvertimeEnd() == null) return 0;
        return Math.max(0, Duration.between(getOvertimeStart(), getOvertimeEnd()).toMinutes());
    }

}
