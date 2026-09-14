package com.company.cms.domain.attendance.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import com.company.cms.domain.user.entity.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;

// 한 사람의 하루 출퇴근 기록. 출근 버튼을 누를 때 만들어지고, 퇴근 버튼으로 clockOut 이 채워진다.
@Entity
@Table(name = "attendance_records")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AttendanceRecord extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "record_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "work_date", nullable = false)
    private LocalDate workDate;

    @Column(name = "clock_in", nullable = false)
    private LocalDateTime clockIn;

    @Column(name = "clock_out")
    private LocalDateTime clockOut;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private AttendanceStatus status;

    @Column(name = "note", length = 200)
    private String note;

    public AttendanceRecord(User user, LocalDate workDate, LocalDateTime clockIn, boolean late) {
        this.user = user;
        this.workDate = workDate;
        this.clockIn = clockIn;
        this.status = AttendanceStatus.of(late, false);
    }

    public boolean isClockedOut() {
        return clockOut != null;
    }

    public void clockOut(LocalDateTime at, boolean earlyLeave) {
        this.clockOut = at;
        this.status = AttendanceStatus.of(status.isLate(), earlyLeave);
    }

    // 출근부터 퇴근까지의 분. 아직 퇴근 전이면 null (화면은 "근무 중" 으로 경과 시간을 직접 센다)
    public Long workedMinutes() {
        return clockOut == null ? null : Duration.between(clockIn, clockOut).toMinutes();
    }
}
