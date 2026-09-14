package com.company.cms.domain.leave;

import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.leave.entity.LeaveType;

import java.math.BigDecimal;
import java.time.LocalDate;

// 휴가 계산 규칙. 1단계 근태와 같은 평일(월~금) 기준을 쓴다.
public final class LeaveRules {

    // 연차 기본 부여일수 (연초 일괄). 개인별 조정은 관리자 설정 단계에서
    public static final BigDecimal DEFAULT_ANNUAL_DAYS = new BigDecimal("15.0");
    public static final BigDecimal HALF = new BigDecimal("0.5");
    // 한 번에 신청할 수 있는 최대 기간(달력 기준)과, 지난 날짜 신청 허용 범위(병가를 사후에 올리는 경우)
    public static final int MAX_RANGE_DAYS = 30;
    public static final int MAX_DAYS_BACK = 30;

    private LeaveRules() {
    }

    // start~end 사이의 평일 수
    public static int countWorkdays(LocalDate start, LocalDate end) {
        int count = 0;
        for (LocalDate d = start; !d.isAfter(end); d = d.plusDays(1)) {
            if (AttendanceRules.isWorkday(d)) count++;
        }
        return count;
    }

    // 신청 일수: 반차는 0.5(하루), 그 밖에는 평일 수
    public static BigDecimal daysOf(LeaveType type, LocalDate start, LocalDate end) {
        if (type.isHalfDay()) return HALF;
        return new BigDecimal(countWorkdays(start, end)).setScale(1);
    }
}
