package com.company.cms.domain.schedule.repository;

import com.company.cms.domain.schedule.entity.Schedule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface ScheduleRepository extends JpaRepository<Schedule, Long> {

    // 기간 안의 일정 중 요청자가 볼 수 있는 것 (ScheduleService.isVisible 과 같은 규칙):
    // 내가 쓴 것 전부 + 회사 일정 전체 + 팀 일정은 작성자가 나와 같은 부서인 것(관리자는 모든 부서).
    // 팀은 작성자의 지금 부서로 본다 (부서를 옮기면 그 사람이 쓴 팀 일정도 새 부서로 간다). 작성자를 함께 읽어 이름을 바로 내려준다.
    @Query("""
        SELECT s FROM Schedule s JOIN FETCH s.owner o
        WHERE s.date BETWEEN :from AND :to
          AND (
            o.id = :userId
            OR s.type = com.company.cms.domain.schedule.entity.ScheduleType.COMPANY
            OR (s.type = com.company.cms.domain.schedule.entity.ScheduleType.TEAM
                AND (:admin = true OR (:department IS NOT NULL AND o.department = :department)))
          )
        ORDER BY s.date ASC, s.startHour ASC, s.id ASC
        """)
    List<Schedule> findVisibleBetween(
            @Param("from") LocalDate from, @Param("to") LocalDate to,
            @Param("userId") Long userId, @Param("department") String department, @Param("admin") boolean admin);

    @Query("SELECT s FROM Schedule s JOIN FETCH s.owner WHERE s.id = :id")
    Optional<Schedule> findByIdWithOwner(@Param("id") Long id);
}
