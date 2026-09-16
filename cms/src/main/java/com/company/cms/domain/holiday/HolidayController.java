package com.company.cms.domain.holiday;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.time.LocalDate;
import java.util.List;

// 달력 화면들이 쓰는 공휴일 목록. 계산(근무일·휴가 일수)과 같은 표를 보도록 서버에서 내려 준다.
// 자주 바뀌지 않으므로 브라우저가 하루 동안 다시 묻지 않게 한다.
@RestController
@RequestMapping("/api/intranet/holidays")
public class HolidayController {

    @GetMapping
    public ResponseEntity<List<Holidays.Holiday>> between(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (to.isBefore(from)) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=" + Duration.ofDays(1).toSeconds())
                .body(Holidays.between(from, to));
    }
}
