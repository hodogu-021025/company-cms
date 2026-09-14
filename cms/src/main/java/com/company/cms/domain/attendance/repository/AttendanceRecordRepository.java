package com.company.cms.domain.attendance.repository;

import com.company.cms.domain.attendance.entity.AttendanceRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord, Long> {

    Optional<AttendanceRecord> findByUserIdAndWorkDate(Long userId, LocalDate workDate);

    List<AttendanceRecord> findAllByUserIdAndWorkDateBetweenOrderByWorkDateAsc(Long userId, LocalDate from, LocalDate to);

    List<AttendanceRecord> findAllByUserId(Long userId);
}
