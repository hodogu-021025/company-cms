package com.company.cms.domain.holiday;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

// 공휴일 관리 (관리자만: /api/admin/** 는 SecurityConfig 가 관리자만 통과시킨다)
@RestController
@RequestMapping("/api/admin/holidays")
public class HolidayAdminController {

    private final HolidayService service;
    private final com.company.cms.domain.audit.AdminAuditService audit;

    public HolidayAdminController(HolidayService service, com.company.cms.domain.audit.AdminAuditService audit) {
        this.service = service;
        this.audit = audit;
    }

    // 다룰 수 있는 연도 (이상한 연도로 날짜를 만들다 500 이 나지 않게)
    static final int MIN_YEAR = 2000;
    static final int MAX_YEAR = 2100;

    private static void checkYear(int year) {
        if (year < MIN_YEAR || year > MAX_YEAR) {
            throw new IllegalArgumentException("연도는 " + MIN_YEAR + "년부터 " + MAX_YEAR + "년까지입니다.");
        }
    }

    public record HolidayRow(LocalDate date, String name, String source) {
        static HolidayRow from(HolidayEntry e) {
            return new HolidayRow(e.getDate(), e.getName(), e.getSource());
        }
    }

    // 한 해의 공휴일과, 공공데이터포털 가져오기를 쓸 수 있는지(인증키 설정 여부)
    public record YearResponse(int year, boolean apiConfigured, List<HolidayRow> holidays) {
    }

    public record SaveRequest(String name) {
    }

    @GetMapping
    public ResponseEntity<YearResponse> list(@RequestParam int year) {
        checkYear(year);
        return ResponseEntity.ok(new YearResponse(year, service.apiConfigured(), service.list(year).stream().map(HolidayRow::from).toList()));
    }

    // 한 날을 넣거나 이름을 바꾼다
    @PutMapping("/{date}")
    public ResponseEntity<HolidayRow> save(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date, @RequestBody SaveRequest request,
                                           @org.springframework.security.core.annotation.AuthenticationPrincipal com.company.cms.common.security.AuthenticatedUser me) {
        checkYear(date.getYear());
        HolidayRow saved = HolidayRow.from(service.save(date, request.name()));
        audit.record(me, "공휴일 저장", date.toString(), saved.name());
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/{date}")
    public ResponseEntity<Void> delete(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                       @org.springframework.security.core.annotation.AuthenticationPrincipal com.company.cms.common.security.AuthenticatedUser me) {
        service.delete(date);
        audit.record(me, "공휴일 삭제", date.toString(), null);
        return ResponseEntity.noContent().build();
    }

    // 공공데이터포털에서 그 해를 가져온다. 인증키가 없으면 400
    @PostMapping("/import")
    public ResponseEntity<Map<String, Integer>> importYear(@RequestParam int year,
                                                           @org.springframework.security.core.annotation.AuthenticationPrincipal com.company.cms.common.security.AuthenticatedUser me) {
        checkYear(year);
        if (!service.apiConfigured()) {
            throw new IllegalArgumentException("공휴일 API 인증키가 설정되지 않아 가져올 수 없습니다. 직접 추가해주세요.");
        }
        try {
            int changed = service.importYear(year);
            audit.record(me, "공휴일 가져오기", year + "년", "바뀐 날 " + changed + "개");
            return ResponseEntity.ok(Map.of("changed", changed));
        } catch (IllegalStateException e) {
            throw new IllegalArgumentException(e.getMessage());
        }
    }
}
