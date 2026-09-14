package com.company.cms.domain.attendance.entity;

// 하루 출퇴근의 판정. 출근 때 NORMAL/LATE 가 정해지고, 조퇴면 퇴근 때 EARLY_LEAVE 가 더해진다.
public enum AttendanceStatus {
    NORMAL, LATE, EARLY_LEAVE, LATE_EARLY_LEAVE;

    public static AttendanceStatus of(boolean late, boolean earlyLeave) {
        if (late && earlyLeave) return LATE_EARLY_LEAVE;
        if (late) return LATE;
        if (earlyLeave) return EARLY_LEAVE;
        return NORMAL;
    }

    public boolean isLate() {
        return this == LATE || this == LATE_EARLY_LEAVE;
    }

    public boolean isEarlyLeave() {
        return this == EARLY_LEAVE || this == LATE_EARLY_LEAVE;
    }
}
