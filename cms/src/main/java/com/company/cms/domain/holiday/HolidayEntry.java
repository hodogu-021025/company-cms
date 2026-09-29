package com.company.cms.domain.holiday;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

// 공휴일 한 날 (V45). 날짜가 키라 같은 날에는 하나만. source: MANUAL(관리자 입력) / API(공공데이터포털에서 가져옴)
@Entity
@Table(name = "holidays")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class HolidayEntry {

    public static final String MANUAL = "MANUAL";
    public static final String API = "API";

    @Id
    @Column(name = "holiday_date")
    private LocalDate date;

    @Column(name = "name", length = 50, nullable = false)
    private String name;

    @Column(name = "source", length = 10, nullable = false)
    private String source;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public HolidayEntry(LocalDate date, String name, String source, LocalDateTime now) {
        this.date = date;
        this.name = name;
        this.source = source;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void rename(String name, String source, LocalDateTime now) {
        this.name = name;
        this.source = source;
        this.updatedAt = now;
    }
}
