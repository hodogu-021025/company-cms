package com.company.cms.domain.attendance.dto;

import com.company.cms.domain.attendance.entity.AttendanceCorrection;
import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.entity.CorrectionStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

// 근태 정정 요청의 요청·응답 모양
public final class CorrectionDtos {

    private CorrectionDtos() {
    }

    // 시각은 그 날의 "09:00" 형태. 퇴근은 오늘 날짜일 때만 비워 둘 수 있다.
    // overtimeEnd: 끝난 초과 근무의 실제 종료 시각 (고치지 않으면 null). 초과 근무만 한 날은 이것만 보낸다(출퇴근 null)
    public record CreateRequest(LocalDate workDate, LocalTime clockIn, LocalTime clockOut, LocalTime overtimeEnd, String reason) {
    }

    public record DecideRequest(String note) {
    }

    // before: 요청할 때와 지금의 그 날 기록 (없으면 null). 결정하는 사람이 무엇이 바뀌는지 본다
    public record Response(
            Long id,
            Long userId,
            String requesterName,
            String department,
            LocalDate workDate,
            LocalDateTime clockIn,
            LocalDateTime clockOut,
            LocalDateTime overtimeEnd,
            String reason,
            CorrectionStatus status,
            String deciderName,
            LocalDateTime decidedAt,
            String decisionNote,
            LocalDateTime createdAt,
            Before before
    ) {
        public static Response of(AttendanceCorrection c, AttendanceRecord current, boolean withRequester) {
            return new Response(c.getId(), c.getUser().getId(),
                    withRequester ? c.getUser().getFullName() : null,
                    withRequester ? c.getUser().getDepartment() : null,
                    c.getWorkDate(), c.getClockIn(), c.getClockOut(), c.getOvertimeEnd(), c.getReason(), c.getStatus(),
                    c.getDecider() == null ? null : c.getDecider().getFullName(), c.getDecidedAt(), c.getDecisionNote(),
                    c.getCreatedAt(),
                    current == null ? null : new Before(current.getClockIn(), current.getClockOut(), current.isOvertimeOnly(),
                            current.getOvertimeStart(), current.getOvertimeEnd()));
        }
    }

    public record Before(LocalDateTime clockIn, LocalDateTime clockOut, boolean overtimeOnly,
                         LocalDateTime overtimeStart, LocalDateTime overtimeEnd) {
    }
}
