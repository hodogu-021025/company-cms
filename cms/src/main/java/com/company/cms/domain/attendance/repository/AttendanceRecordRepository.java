package com.company.cms.domain.attendance.repository;

import com.company.cms.domain.attendance.entity.AttendanceRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord, Long> {

    Optional<AttendanceRecord> findByUserIdAndWorkDate(Long userId, LocalDate workDate);

    List<AttendanceRecord> findAllByUserIdAndWorkDateBetweenOrderByWorkDateAsc(Long userId, LocalDate from, LocalDate to);

    // 자동 퇴근 처리 대상: 그날 아직 퇴근하지 않은 기록
    List<AttendanceRecord> findAllByWorkDateAndClockOutIsNull(LocalDate workDate);

    List<AttendanceRecord> findAllByUserId(Long userId);
}
