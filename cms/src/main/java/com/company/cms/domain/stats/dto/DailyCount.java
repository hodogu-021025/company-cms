package com.company.cms.domain.stats.dto;

import java.time.LocalDate;

public record DailyCount(LocalDate date, long count) {
}
