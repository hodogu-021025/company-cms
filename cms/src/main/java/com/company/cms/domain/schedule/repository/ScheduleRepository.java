package com.company.cms.domain.schedule.repository;

import com.company.cms.domain.schedule.entity.Schedule;
import com.company.cms.domain.schedule.entity.ScheduleType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface ScheduleRepository extends JpaRepository<Schedule, Long> {

    // 기간 안의 일정 중 요청자가 볼 수 있는 것: 팀·기타 전체 + 본인의 개인 일정. 작성자를 함께 읽어 이름을 바로 내려준다.
    @Query("""
        SELECT s FROM Schedule s JOIN FETCH s.owner
        WHERE s.date BETWEEN :from AND :to
          AND (s.type <> :personal OR s.owner.id = :userId)
        ORDER BY s.date ASC, s.startHour ASC, s.id ASC
        """)
    List<Schedule> findVisibleBetween(
            @Param("from") LocalDate from, @Param("to") LocalDate to,
            @Param("userId") Long userId, @Param("personal") ScheduleType personal);

    @Query("SELECT s FROM Schedule s JOIN FETCH s.owner WHERE s.id = :id")
    Optional<Schedule> findByIdWithOwner(@Param("id") Long id);
}
