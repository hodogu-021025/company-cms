package com.company.cms.domain.holiday;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface HolidayEntryRepository extends JpaRepository<HolidayEntry, LocalDate> {

    List<HolidayEntry> findAllByDateBetweenOrderByDateAsc(LocalDate from, LocalDate to);

    boolean existsByDateBetween(LocalDate from, LocalDate to);
}
