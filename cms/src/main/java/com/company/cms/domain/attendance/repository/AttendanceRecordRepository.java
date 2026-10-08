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

    // 계정을 지울 수 있는지: 근태 기록이 있으면 지우지 않고 잠근다
    boolean existsByUserId(Long userId);

    Optional<AttendanceRecord> findByUserIdAndWorkDate(Long userId, LocalDate workDate);

    List<AttendanceRecord> findAllByUserIdAndWorkDateBetweenOrderByWorkDateAsc(Long userId, LocalDate from, LocalDate to);

    // 팀 근태·정정 결정함: 여러 사람의 기간 기록을 한 번에. 엔티티를 만들지 않고 요약·표시에 필요한 열만 읽는다
    @Query("""
        SELECT new com.company.cms.domain.attendance.dto.TeamRecordRow(
            r.user.id, r.workDate, r.clockIn, r.clockOut, r.overtimeStart, r.overtimeEnd, r.status, r.note)
        FROM AttendanceRecord r
        WHERE r.user.id IN :userIds AND r.workDate BETWEEN :from AND :to
        """)
    List<com.company.cms.domain.attendance.dto.TeamRecordRow> findRowsBetween(@Param("userIds") java.util.Collection<Long> userIds,
                                                                            @Param("from") LocalDate from, @Param("to") LocalDate to);

    // 퇴근이 찍히지 않은 기록이 있는 날짜들 (자동 퇴근을 놓친 날을 되짚는다)
    @Query("SELECT DISTINCT r.workDate FROM AttendanceRecord r WHERE r.workDate BETWEEN :from AND :to AND r.clockOut IS NULL")
    List<LocalDate> findOpenWorkDatesBetween(@Param("from") LocalDate from, @Param("to") LocalDate to);

    // 퇴근이 비어 있는 날짜 전부 (오늘까지). 열린 기록은 몇 건뿐이라 날짜 제한 없이 본다
    @Query("SELECT DISTINCT r.workDate FROM AttendanceRecord r WHERE r.workDate <= :to AND r.clockOut IS NULL")
    List<LocalDate> findOpenWorkDatesUpTo(@Param("to") LocalDate to);

    // 근무 종료 뒤(:workEnd 이후)에 출근해 아직 퇴근하지 않은 기록의 사용자 (자정 마감 대상)
    @Query("SELECT r.user.id FROM AttendanceRecord r WHERE r.workDate = :date AND r.clockOut IS NULL AND r.clockIn > :workEnd")
    List<Long> findUserIdsOpenAfterWorkEnd(@Param("date") LocalDate date, @Param("workEnd") LocalDateTime workEnd);

    // 위 기록을 그 근무일 24:00(:cutoff)으로 한 번에 마감한다
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
        UPDATE AttendanceRecord r SET r.clockOut = :cutoff, r.note = :note, r.updatedAt = :now
        WHERE r.workDate = :date AND r.clockOut IS NULL AND r.clockIn > :workEnd
        """)
    int closeOpenAfterWorkEnd(@Param("date") LocalDate date, @Param("workEnd") LocalDateTime workEnd, @Param("cutoff") LocalDateTime cutoff,
                              @Param("note") String note, @Param("now") LocalDateTime now);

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

    // 한 근무일의 끝내지 않은 초과 근무를 그 날 24:00(다음 날 00:00, cutoff)으로 한 번에 끝낸다.
    // 종료 시각은 SQL 에서 계산하지 않고 바인딩한다: DB 에서 만든 시각은 드라이버의 시간대 변환을 거치지 않아
    // JVM 시간대가 한국이 아니면(CI 등) 읽을 때 9시간 어긋난다
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
        UPDATE AttendanceRecord r SET r.overtimeEnd = :cutoff, r.updatedAt = :now
        WHERE r.workDate = :date AND r.overtimeStart IS NOT NULL AND r.overtimeEnd IS NULL
        """)
    int autoEndOvertimeOn(@Param("date") LocalDate date, @Param("cutoff") LocalDateTime cutoff, @Param("now") LocalDateTime now);

    List<AttendanceRecord> findAllByUserId(Long userId);
}
