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

    // 팀 근태: 여러 사람의 한 달 기록을 한 번에
    List<AttendanceRecord> findAllByUserIdInAndWorkDateBetween(java.util.Collection<Long> userIds, LocalDate from, LocalDate to);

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

    // 자정 자동 종료 대상: [from, today) 사이 날짜에 시작해 아직 끝내지 않은 초과 근무를 가진 사용자.
    // 날짜 범위를 좁혀 work_date 인덱스로 최근 며칠만 본다 (기록이 쌓여도 매일 밤 전체 이력을 훑지 않는다)
    // 사람과 날짜를 함께 읽어, 끝낸 뒤 그 날짜로 알림(정정 요청 링크)을 남긴다
    @Query("""
        SELECT new com.company.cms.domain.attendance.dto.OpenOvertimeRow(r.user.id, r.workDate) FROM AttendanceRecord r
        WHERE r.workDate >= :from AND r.workDate < :today AND r.overtimeStart IS NOT NULL AND r.overtimeEnd IS NULL
        """)
    List<com.company.cms.domain.attendance.dto.OpenOvertimeRow> findOpenOvertimeBetween(@Param("from") LocalDate from, @Param("today") LocalDate today);

    // 위 대상의 초과 근무를 그 근무일의 24:00(다음 날 00:00)으로 한 번에 끝낸다.
    // 작업이 늦게 돌거나 하루 건너뛰어도 끝난 시각은 늘 그 날 24:00 이다 (날짜 계산이 필요해 네이티브 쿼리)
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
        UPDATE attendance_records
        SET overtime_end = TIMESTAMP(DATE_ADD(work_date, INTERVAL 1 DAY)), updated_at = :now
        WHERE work_date >= :from AND work_date < :today AND overtime_start IS NOT NULL AND overtime_end IS NULL
        """, nativeQuery = true)
    int autoEndOvertime(@Param("from") LocalDate from, @Param("today") LocalDate today, @Param("now") LocalDateTime now);

    List<AttendanceRecord> findAllByUserId(Long userId);
}
