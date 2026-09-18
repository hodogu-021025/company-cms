package com.company.cms.domain.attendance.repository;

import com.company.cms.domain.attendance.entity.AttendanceRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord, Long> {

    Optional<AttendanceRecord> findByUserIdAndWorkDate(Long userId, LocalDate workDate);

    List<AttendanceRecord> findAllByUserIdAndWorkDateBetweenOrderByWorkDateAsc(Long userId, LocalDate from, LocalDate to);

    // 자동 퇴근 처리 대상(그날 근무 종료 전에 출근했고 아직 퇴근 전)의 사용자 id. 실시간 신호를 보낼 사람을 알기 위해 id 만 읽는다
    @Query("SELECT r.user.id FROM AttendanceRecord r WHERE r.workDate = :date AND r.clockOut IS NULL AND r.clockIn <= :at")
    List<Long> findUserIdsToAutoClose(@Param("date") LocalDate date, @Param("at") LocalDateTime at);

    // 위 대상을 한 번의 UPDATE 로 마감한다 (기록마다 UPDATE 하나씩 보내면 직원 수만큼 원격 DB 왕복이 생긴다).
    // 열린 기록의 판정은 NORMAL/LATE 뿐이고 자동 마감은 조퇴로 잡지 않으므로 status 는 그대로 둔다.
    // 벌크 UPDATE 는 감사 시각을 채우지 않아 updatedAt 도 직접 쓴다
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
        UPDATE AttendanceRecord r SET r.clockOut = :at, r.note = :note, r.updatedAt = :now
        WHERE r.workDate = :date AND r.clockOut IS NULL AND r.clockIn <= :at
        """)
    int autoClose(@Param("date") LocalDate date, @Param("at") LocalDateTime at, @Param("note") String note, @Param("now") LocalDateTime now);

    List<AttendanceRecord> findAllByUserId(Long userId);
}
