package com.company.cms.domain.schedule.entity;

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

import java.time.LocalDate;

// 인트라넷 일정. 하루 안에서 startHour(포함) ~ endHour(배타) 의 1시간 단위 구간을 차지한다. 예: 9~11 = 09:00-11:00
@Entity
@Table(name = "schedules")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Schedule extends BaseTimeEntity {

    public static final int MIN_HOUR = 0;
    public static final int MAX_HOUR = 24;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "schedule_id")
    private Long id;

    @Column(name = "schedule_date", nullable = false)
    private LocalDate date;

    // 0~24 라 TINYINT 로 저장한다. ddl-auto=validate 가 int 필드를 INTEGER 로 기대하므로 컬럼 타입을 명시해 맞춘다.
    @Column(name = "start_hour", nullable = false, columnDefinition = "TINYINT")
    private int startHour;

    @Column(name = "end_hour", nullable = false, columnDefinition = "TINYINT")
    private int endHour;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", length = 20, nullable = false)
    private ScheduleType type;

    @Column(name = "title", length = 100, nullable = false)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    public Schedule(User owner, LocalDate date, int startHour, int endHour, ScheduleType type, String title, String description) {
        this.owner = owner;
        update(date, startHour, endHour, type, title, description);
    }

    public void update(LocalDate date, int startHour, int endHour, ScheduleType type, String title, String description) {
        if (startHour < MIN_HOUR || endHour > MAX_HOUR || startHour >= endHour) {
            throw new IllegalArgumentException("일정 시간은 0~24시 사이여야 하고 종료가 시작보다 뒤여야 합니다.");
        }
        this.date = date;
        this.startHour = startHour;
        this.endHour = endHour;
        this.type = type;
        this.title = title.strip();
        this.description = description == null || description.isBlank() ? null : description.strip();
    }

    public boolean isOwnedBy(Long userId) {
        return owner != null && owner.getId().equals(userId);
    }

    // 개인 일정은 본인만, 나머지는 직원 전체가 볼 수 있다
    public boolean isVisibleTo(Long userId) {
        return type != ScheduleType.PERSONAL || isOwnedBy(userId);
    }
}
